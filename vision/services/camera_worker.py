import threading
import time
import logging
import cv2
import httpx
import numpy as np
from datetime import datetime, timezone
from .detector import detect_persons, is_seat_occupied

logger = logging.getLogger(__name__)


class HTTPFrameReader(threading.Thread):
    """Polls a JPEG frame endpoint (used for phone cameras)."""

    def __init__(self, url: str, poll_interval: float):
        super().__init__(daemon=True)
        self.url = url
        self.poll_interval = poll_interval
        self.frame: np.ndarray | None = None
        self.connected = False
        self.running = True
        self._lock = threading.Lock()

    def run(self):
        while self.running:
            try:
                response = httpx.get(self.url, timeout=5.0)
                if response.status_code == 200:
                    nparr = np.frombuffer(response.content, np.uint8)
                    frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
                    if frame is not None:
                        with self._lock:
                            self.frame = frame
                            self.connected = True
                elif response.status_code == 404:
                    with self._lock:
                        self.connected = False
            except Exception:
                with self._lock:
                    self.connected = False
            time.sleep(self.poll_interval)

    def get_frame(self) -> tuple[np.ndarray | None, bool]:
        with self._lock:
            return self.frame.copy() if self.frame is not None else None, self.connected

    def stop(self):
        self.running = False


class RTSPReader(threading.Thread):
    """Continuously reads frames from RTSP stream to keep buffer drained."""

    def __init__(self, rtsp_url: str):
        super().__init__(daemon=True)
        self.rtsp_url = rtsp_url
        self.frame: np.ndarray | None = None
        self.connected = False
        self.running = True
        self._lock = threading.Lock()

    def run(self):
        while self.running:
            cap = cv2.VideoCapture(self.rtsp_url)
            if cap.isOpened():
                with self._lock:
                    self.connected = True
                while self.running:
                    ret, frame = cap.read()
                    if ret:
                        with self._lock:
                            self.frame = frame
                    else:
                        break
            cap.release()
            with self._lock:
                self.connected = False
            if self.running:
                time.sleep(5)

    def get_frame(self) -> tuple[np.ndarray | None, bool]:
        with self._lock:
            return self.frame.copy() if self.frame is not None else None, self.connected

    def stop(self):
        self.running = False


class CameraWorker:
    def __init__(
        self,
        camera_id: str,
        rtsp_url: str,
        seats: list[dict],
        webhook_url: str,
        webhook_secret: str,
        frame_interval: float,
        confidence_threshold: float,
        consecutive_frames: int,
    ):
        self.camera_id = camera_id
        self.rtsp_url = rtsp_url
        self.seats = seats
        self.webhook_url = webhook_url
        self.webhook_secret = webhook_secret
        self.frame_interval = frame_interval
        self.confidence_threshold = confidence_threshold
        self.consecutive_frames = consecutive_frames

        # seat_id -> {"is_occupied": bool, "consecutive": int}
        self._states: dict[str, dict] = {s["id"]: {"is_occupied": False, "consecutive": 0} for s in seats}
        self._last_confirmed: dict[str, bool] = {s["id"]: False for s in seats}

        if rtsp_url.startswith("http://") or rtsp_url.startswith("https://"):
            self._reader: RTSPReader | HTTPFrameReader = HTTPFrameReader(rtsp_url, frame_interval)
        else:
            self._reader = RTSPReader(rtsp_url)
        self._worker_thread: threading.Thread | None = None
        self._running = False
        self._offline_notified = False

    def start(self):
        self._running = True
        self._reader.start()
        self._worker_thread = threading.Thread(target=self._run, daemon=True)
        self._worker_thread.start()

    def stop(self):
        self._running = False
        self._reader.stop()

    def get_current_frame_jpeg(self) -> bytes | None:
        frame, _ = self._reader.get_frame()
        if frame is None:
            return None
        _, buffer = cv2.imencode(".jpg", frame)
        return buffer.tobytes()

    def update_seats(self, seats: list[dict]):
        self.seats = seats
        for s in seats:
            if s["id"] not in self._states:
                self._states[s["id"]] = {"is_occupied": False, "consecutive": 0}
                self._last_confirmed[s["id"]] = False

    def _run(self):
        while self._running:
            frame, connected = self._reader.get_frame()

            if not connected or frame is None:
                if not self._offline_notified:
                    self._notify_camera_status("offline")
                    self._offline_notified = True
                time.sleep(self.frame_interval)
                continue

            if self._offline_notified:
                self._notify_camera_status("online")
                self._offline_notified = False

            persons = detect_persons(frame, self.confidence_threshold)
            self._process_occupancy(persons)
            time.sleep(self.frame_interval)

    def _process_occupancy(self, persons: list[dict]):
        for seat in self.seats:
            seat_id = seat["id"]
            currently_occupied = is_seat_occupied(seat, persons)
            state = self._states[seat_id]

            if currently_occupied == state["is_occupied"]:
                state["consecutive"] += 1
            else:
                state["consecutive"] = 1
                state["is_occupied"] = currently_occupied

            if state["consecutive"] >= self.consecutive_frames:
                confirmed = state["is_occupied"]
                if confirmed != self._last_confirmed.get(seat_id):
                    self._last_confirmed[seat_id] = confirmed
                    self._notify_seat_state(seat_id, confirmed)

    def _notify_seat_state(self, seat_id: str, is_occupied: bool):
        payload = {
            "type": "seat_update",
            "cameraId": self.camera_id,
            "seatId": seat_id,
            "isOccupied": is_occupied,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        self._post_webhook(payload)

    def _notify_camera_status(self, status: str):
        payload = {
            "type": "camera_status",
            "cameraId": self.camera_id,
            "status": status,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        self._post_webhook(payload)

    def _post_webhook(self, payload: dict):
        try:
            with httpx.Client(timeout=5.0) as client:
                client.post(
                    self.webhook_url,
                    json=payload,
                    headers={"X-Webhook-Secret": self.webhook_secret},
                )
        except Exception as e:
            logger.warning("Webhook delivery failed: %s", e)
