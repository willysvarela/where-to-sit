import numpy as np
from .detector import detect_chairs


def _cluster_rows(centers_y: list[float], avg_height: float) -> list[list[int]]:
    """Group seat indices into rows by y-coordinate proximity."""
    if not centers_y:
        return []

    threshold = avg_height * 0.5
    sorted_indices = sorted(range(len(centers_y)), key=lambda i: centers_y[i])
    rows: list[list[int]] = []
    current_row = [sorted_indices[0]]

    for idx in sorted_indices[1:]:
        if abs(centers_y[idx] - centers_y[current_row[-1]]) <= threshold:
            current_row.append(idx)
        else:
            rows.append(current_row)
            current_row = [idx]
    rows.append(current_row)
    return rows


def generate_grid(frame: np.ndarray) -> list[dict]:
    chairs = detect_chairs(frame)
    if not chairs:
        return []

    avg_height = np.mean([c["height"] for c in chairs])
    centers_y = [c["y"] + c["height"] / 2 for c in chairs]
    rows = _cluster_rows(centers_y, avg_height)

    seats = []
    row_letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

    for row_idx, row_indices in enumerate(rows):
        row_label = row_letters[row_idx % len(row_letters)]
        # Sort seats in row by x-coordinate (left to right)
        sorted_row = sorted(row_indices, key=lambda i: chairs[i]["x"])
        for col_idx, chair_idx in enumerate(sorted_row):
            chair = chairs[chair_idx]
            seats.append({
                "label": f"{row_label}{col_idx + 1}",
                "row": row_label,
                "col": col_idx + 1,
                "x": chair["x"],
                "y": chair["y"],
                "width": chair["width"],
                "height": chair["height"],
            })

    return seats
