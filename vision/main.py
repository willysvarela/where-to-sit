import os
import io
import logging
import cv2
import httpx
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

from services.camera_worker import CameraWorker
from services.grid_generator import generate_grid

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(title="Where to Sit — Vision Service")

WEBHOOK_URL = os.environ["WEBHOOK_URL"]
WEBHOOK_SECRET = os.environ["VISION_WEBHOOK_SECRET"]
FRAME_INTERVAL = float(os.getenv("FRAME_INTERVAL_SECONDS", "3"))
CONFIDENCE_THRESHOLD = float(os.getenv("CONFIDENCE_THRESHOLD", "0.6"))
CONSECUTIVE_FRAMES = int(os.getenv("CONSECUTIVE_FRAMES", "2"))

# camera_id -> CameraWorker
_workers: dict[str, CameraWorker] = {}


class SeatConfig(BaseModel):
    id: str
    label: str
    row: str
    col: int
    x: float
    y: float
    width: float
    height: float


class StartCameraRequest(BaseModel):
    cameraId: str
    rtspUrl: str
    seats: list[SeatConfig]
    frameInterval: float | None = None
    confidenceThreshold: float | None = None
    consecutiveFrames: int | None = None


class UpdateSeatsRequest(BaseModel):
    seats: list[SeatConfig]


class GenerateGridRequest(BaseModel):
    rtspUrl: str


@app.get("/health")
def health():
    return {"status": "ok", "workers": list(_workers.keys())}


@app.post("/cameras/start")
def start_camera(req: StartCameraRequest):
    if req.cameraId in _workers:
        _workers[req.cameraId].stop()

    worker = CameraWorker(
        camera_id=req.cameraId,
        rtsp_url=req.rtspUrl,
        seats=[s.model_dump() for s in req.seats],
        webhook_url=WEBHOOK_URL,
        webhook_secret=WEBHOOK_SECRET,
        frame_interval=req.frameInterval or FRAME_INTERVAL,
        confidence_threshold=req.confidenceThreshold or CONFIDENCE_THRESHOLD,
        consecutive_frames=req.consecutiveFrames or CONSECUTIVE_FRAMES,
    )
    worker.start()
    _workers[req.cameraId] = worker
    logger.info("Started camera worker: %s", req.cameraId)
    return {"status": "started", "cameraId": req.cameraId}


@app.post("/cameras/{camera_id}/stop")
def stop_camera(camera_id: str):
    worker = _workers.pop(camera_id, None)
    if worker:
        worker.stop()
        logger.info("Stopped camera worker: %s", camera_id)
    return {"status": "stopped", "cameraId": camera_id}


@app.post("/cameras/{camera_id}/seats")
def update_seats(camera_id: str, req: UpdateSeatsRequest):
    worker = _workers.get(camera_id)
    if not worker:
        raise HTTPException(status_code=404, detail="Camera worker not running")
    worker.update_seats([s.model_dump() for s in req.seats])
    return {"status": "updated"}


@app.get("/cameras/{camera_id}/frame")
def get_frame(camera_id: str):
    worker = _workers.get(camera_id)
    if not worker:
        raise HTTPException(status_code=404, detail="Camera worker not running")
    jpeg = worker.get_current_frame_jpeg()
    if jpeg is None:
        raise HTTPException(status_code=503, detail="No frame available")
    return Response(content=jpeg, media_type="image/jpeg")


@app.post("/grid/generate")
def generate_grid_endpoint(req: GenerateGridRequest):
    if req.rtspUrl.startswith("http://") or req.rtspUrl.startswith("https://"):
        try:
            response = httpx.get(req.rtspUrl, timeout=10.0)
            if response.status_code == 404:
                raise HTTPException(status_code=503, detail="No frame available yet — start the phone camera first")
            response.raise_for_status()
            nparr = np.frombuffer(response.content, np.uint8)
            frame = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
            if frame is None:
                raise HTTPException(status_code=503, detail="Could not decode frame")
        except HTTPException:
            raise
        except Exception as e:
            raise HTTPException(status_code=503, detail=f"Cannot fetch frame: {e}")
    else:
        cap = cv2.VideoCapture(req.rtspUrl)
        if not cap.isOpened():
            raise HTTPException(status_code=503, detail="Cannot connect to RTSP stream")
        ret, frame = cap.read()
        cap.release()
        if not ret:
            raise HTTPException(status_code=503, detail="Cannot read frame from stream")

    seats = generate_grid(frame)
    _, buffer = cv2.imencode(".jpg", frame)
    frame_b64 = __import__("base64").b64encode(buffer.tobytes()).decode()

    return {"seats": seats, "frame": frame_b64}
