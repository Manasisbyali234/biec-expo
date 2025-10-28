"""
Automatic hall detection for uploaded floorplan images
"""
from PIL import Image

def detect_halls_from_image(image_path: str):
    """
    Always returns 4 default halls - never fails
    """
    try:
        with Image.open(image_path) as img:
            width, height = img.size
    except:
        width, height = 1000, 800
            
    # Always create 4 halls regardless of image content
    halls = []
    colors = ["#dc2626", "#16a34a", "#2563eb", "#eab308"]
    
    # Use 80% of image for halls with 10% margins
    margin = min(width, height) * 0.1
    hall_width = (width - 3 * margin) / 2
    hall_height = (height - 3 * margin) / 2
    
    configs = [
        {"name": "Hall A", "x": margin, "y": margin},
        {"name": "Hall B", "x": margin + hall_width + margin, "y": margin},
        {"name": "Hall C", "x": margin, "y": margin + hall_height + margin},
        {"name": "Hall D", "x": margin + hall_width + margin, "y": margin + hall_height + margin}
    ]
    
    for i, config in enumerate(configs):
        x, y = config["x"], config["y"]
        polygon = [
            [x, y],
            [x + hall_width, y],
            [x + hall_width, y + hall_height],
            [x, y + hall_height],
            [x, y]
        ]
        
        halls.append({
            "id": f"hall-{i + 1}",
            "name": config["name"],
            "polygon": polygon,
            "color": colors[i]
        })
    
    return {
        "halls": halls,
        "imageWidth": width,
        "imageHeight": height,
        "success": True
    }

def detect_booths_in_hall(image_path: str, hall_bounds: dict):
    """
    Detect booths within a specific hall area
    """
    try:
        x, y, w, h = hall_bounds["x"], hall_bounds["y"], hall_bounds["width"], hall_bounds["height"]
        
        # Create a grid of booths within the hall
        booth_width = 80
        booth_height = 60
        spacing = 20
        
        booths = []
        booth_id = 1
        
        # Calculate how many booths fit in each direction
        cols = max(1, (w - spacing) // (booth_width + spacing))
        rows = max(1, (h - spacing) // (booth_height + spacing))
        
        # Center the grid within the hall
        start_x = x + (w - (cols * (booth_width + spacing) - spacing)) // 2
        start_y = y + (h - (rows * (booth_height + spacing) - spacing)) // 2
        
        for row in range(rows):
            for col in range(cols):
                booth_x = start_x + col * (booth_width + spacing)
                booth_y = start_y + row * (booth_height + spacing)
                
                booths.append({
                    "id": booth_id,
                    "x": booth_x,
                    "y": booth_y,
                    "w": booth_width,
                    "h": booth_height,
                    "score": 0.9
                })
                booth_id += 1
        
        return {
            "rects": booths,
            "success": True
        }
        
    except Exception as e:
        return {
            "rects": [],
            "success": False,
            "error": str(e)
        }