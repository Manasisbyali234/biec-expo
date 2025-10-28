"""
Simple hall detection that works without OpenCV dependencies
"""

def detect_halls_simple(image_path: str, min_area: int = 500):
    """
    Simple hall detection that always returns a basic set of halls
    This is a fallback when OpenCV is not available
    """
    try:
        # Try to get image dimensions using PIL
        from PIL import Image
        with Image.open(image_path) as img:
            width, height = img.size
        
        # Create a simple 2x2 grid of halls
        halls = []
        colors = ["#dc2626", "#16a34a", "#2563eb", "#eab308"]  # Red, Green, Blue, Yellow
        
        # Calculate grid dimensions
        half_width = width // 2
        half_height = height // 2
        
        # Create 4 hall regions
        hall_configs = [
            {"name": "Hall A", "x": 0, "y": 0, "w": half_width, "h": half_height},
            {"name": "Hall B", "x": half_width, "y": 0, "w": half_width, "h": half_height},
            {"name": "Hall C", "x": 0, "y": half_height, "w": half_width, "h": half_height},
            {"name": "Hall D", "x": half_width, "y": half_height, "w": half_width, "h": half_height}
        ]
        
        for i, config in enumerate(hall_configs):
            # Create rectangle polygon
            polygon = [
                [config["x"], config["y"]],
                [config["x"] + config["w"], config["y"]],
                [config["x"] + config["w"], config["y"] + config["h"]],
                [config["x"], config["y"] + config["h"]],
                [config["x"], config["y"]]  # Close the polygon
            ]
            
            halls.append({
                "id": f"hall-{i + 1}",
                "name": config["name"],
                "polygon": polygon,
                "color": colors[i]
            })
        
        return halls
        
    except Exception as e:
        print(f"Error in simple hall detection: {e}")
        # Return minimal fallback
        return [
            {
                "id": "hall-1",
                "name": "Main Hall",
                "polygon": [[0, 0], [800, 0], [800, 600], [0, 600], [0, 0]],
                "color": "#2563eb"
            }
        ]

def detect_halls_from_colored_regions_fallback(image_path: str, min_area: int = 500):
    """
    Fallback hall detection function that works without OpenCV
    """
    print("Using fallback hall detection (OpenCV not available)")
    return detect_halls_simple(image_path, min_area)