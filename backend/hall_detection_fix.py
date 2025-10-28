import cv2
import numpy as np
from typing import List, Dict, Any

def detect_halls_robust(image_path: str, min_area: int = 500) -> List[Dict[str, Any]]:
    """
    Robust hall detection that works with various image types and color schemes.
    Uses multiple detection methods to find distinct regions.
    """
    try:
        image = cv2.imread(image_path)
        if image is None:
            return []

        halls = []
        
        # Method 1: Color-based detection with expanded ranges
        color_halls = _detect_by_color_clustering(image, min_area)
        halls.extend(color_halls)
        
        # Method 2: Contour-based detection for outlined regions
        if len(halls) == 0:
            contour_halls = _detect_by_contours(image, min_area)
            halls.extend(contour_halls)
        
        # Method 3: Watershed segmentation for complex layouts
        if len(halls) == 0:
            watershed_halls = _detect_by_watershed(image, min_area)
            halls.extend(watershed_halls)
        
        # Method 4: Simple grid-based fallback
        if len(halls) == 0:
            grid_halls = _create_grid_halls(image)
            halls.extend(grid_halls)
        
        return halls
        
    except Exception as e:
        print(f"Error in detect_halls_robust: {e}")
        return []

def _detect_by_color_clustering(image, min_area):
    """Detect halls using K-means color clustering"""
    try:
        # Resize for faster processing
        h, w = image.shape[:2]
        scale = min(1.0, 800 / max(h, w))
        if scale < 1.0:
            new_w, new_h = int(w * scale), int(h * scale)
            resized = cv2.resize(image, (new_w, new_h))
        else:
            resized = image.copy()
            scale = 1.0
        
        # Convert to LAB color space for better clustering
        lab = cv2.cvtColor(resized, cv2.COLOR_BGR2LAB)
        
        # Reshape for K-means
        data = lab.reshape((-1, 3))
        data = np.float32(data)
        
        # K-means clustering to find dominant colors
        criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 20, 1.0)
        k = min(8, max(3, len(np.unique(data.reshape(-1))) // 1000))  # Adaptive K
        
        _, labels, centers = cv2.kmeans(data, k, None, criteria, 10, cv2.KMEANS_RANDOM_CENTERS)
        
        # Convert back to image
        centers = np.uint8(centers)
        segmented_data = centers[labels.flatten()]
        segmented_image = segmented_data.reshape(resized.shape)
        
        # Convert back to BGR for contour detection
        segmented_bgr = cv2.cvtColor(segmented_image, cv2.COLOR_LAB2BGR)
        gray = cv2.cvtColor(segmented_bgr, cv2.COLOR_BGR2GRAY)
        
        # Find contours of each segment
        halls = []
        for i in range(k):
            # Create mask for this cluster
            mask = (labels.reshape(resized.shape[:2]) == i).astype(np.uint8) * 255
            
            # Clean up mask
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (5, 5))
            mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, kernel)
            mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
            
            # Find contours
            contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            
            for contour in contours:
                area = cv2.contourArea(contour)
                scaled_area = area / (scale * scale)  # Scale back to original size
                
                if scaled_area >= min_area:
                    # Scale contour back to original size
                    scaled_contour = contour / scale
                    
                    # Simplify polygon
                    epsilon = 0.02 * cv2.arcLength(scaled_contour, True)
                    approx = cv2.approxPolyDP(scaled_contour, epsilon, True)
                    
                    if len(approx) >= 3:
                        polygon = [[int(p[0][0]), int(p[0][1])] for p in approx]
                        
                        halls.append({
                            "id": f"hall-{len(halls) + 1}",
                            "name": f"Hall {len(halls) + 1}",
                            "polygon": polygon,
                            "color": f"#{np.random.randint(0, 255):02x}{np.random.randint(0, 255):02x}{np.random.randint(0, 255):02x}"
                        })
        
        return halls
        
    except Exception as e:
        print(f"Error in color clustering: {e}")
        return []

def _detect_by_contours(image, min_area):
    """Detect halls using edge detection and contours"""
    try:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        
        # Multiple edge detection approaches
        edges1 = cv2.Canny(gray, 30, 100)
        edges2 = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2)
        
        # Combine edges
        edges = cv2.bitwise_or(edges1, 255 - edges2)
        
        # Close gaps
        kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
        edges = cv2.morphologyEx(edges, cv2.MORPH_CLOSE, kernel)
        
        # Find contours
        contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        
        halls = []
        for contour in contours:
            area = cv2.contourArea(contour)
            if area >= min_area:
                # Simplify contour
                epsilon = 0.02 * cv2.arcLength(contour, True)
                approx = cv2.approxPolyDP(contour, epsilon, True)
                
                if len(approx) >= 3:
                    polygon = [[int(p[0][0]), int(p[0][1])] for p in approx]
                    
                    halls.append({
                        "id": f"hall-{len(halls) + 1}",
                        "name": f"Hall {len(halls) + 1}",
                        "polygon": polygon,
                        "color": f"#{np.random.randint(0, 255):02x}{np.random.randint(0, 255):02x}{np.random.randint(0, 255):02x}"
                    })
        
        return halls
        
    except Exception as e:
        print(f"Error in contour detection: {e}")
        return []

def _detect_by_watershed(image, min_area):
    """Detect halls using watershed segmentation"""
    try:
        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        
        # Noise removal
        kernel = np.ones((3,3), np.uint8)
        opening = cv2.morphologyEx(gray, cv2.MORPH_OPEN, kernel, iterations=2)
        
        # Sure background area
        sure_bg = cv2.dilate(opening, kernel, iterations=3)
        
        # Finding sure foreground area
        dist_transform = cv2.distanceTransform(opening, cv2.DIST_L2, 5)
        _, sure_fg = cv2.threshold(dist_transform, 0.7*dist_transform.max(), 255, 0)
        
        # Finding unknown region
        sure_fg = np.uint8(sure_fg)
        unknown = cv2.subtract(sure_bg, sure_fg)
        
        # Marker labelling
        _, markers = cv2.connectedComponents(sure_fg)
        
        # Add one to all labels so that sure background is not 0, but 1
        markers = markers + 1
        
        # Mark the region of unknown with zero
        markers[unknown == 255] = 0
        
        # Apply watershed
        markers = cv2.watershed(image, markers)
        
        # Extract regions
        halls = []
        for label in np.unique(markers):
            if label <= 1:  # Skip background and borders
                continue
                
            # Create mask for this region
            mask = (markers == label).astype(np.uint8) * 255
            
            # Find contours
            contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            
            for contour in contours:
                area = cv2.contourArea(contour)
                if area >= min_area:
                    # Simplify contour
                    epsilon = 0.02 * cv2.arcLength(contour, True)
                    approx = cv2.approxPolyDP(contour, epsilon, True)
                    
                    if len(approx) >= 3:
                        polygon = [[int(p[0][0]), int(p[0][1])] for p in approx]
                        
                        halls.append({
                            "id": f"hall-{len(halls) + 1}",
                            "name": f"Hall {len(halls) + 1}",
                            "polygon": polygon,
                            "color": f"#{np.random.randint(0, 255):02x}{np.random.randint(0, 255):02x}{np.random.randint(0, 255):02x}"
                        })
        
        return halls
        
    except Exception as e:
        print(f"Error in watershed segmentation: {e}")
        return []

def _create_grid_halls(image):
    """Create a simple grid of halls as fallback"""
    try:
        h, w = image.shape[:2]
        
        # Create 2x2 grid
        halls = []
        colors = ["#dc2626", "#16a34a", "#2563eb", "#eab308"]
        
        for i in range(2):
            for j in range(2):
                x = j * w // 2
                y = i * h // 2
                width = w // 2
                height = h // 2
                
                # Create rectangle polygon
                polygon = [
                    [x, y],
                    [x + width, y],
                    [x + width, y + height],
                    [x, y + height],
                    [x, y]  # Close the polygon
                ]
                
                halls.append({
                    "id": f"hall-{len(halls) + 1}",
                    "name": f"Hall {len(halls) + 1}",
                    "polygon": polygon,
                    "color": colors[len(halls) % len(colors)]
                })
        
        return halls
        
    except Exception as e:
        print(f"Error creating grid halls: {e}")
        return []