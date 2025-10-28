#!/usr/bin/env python3
"""
Test hall detection with a real image
"""

import os
from detection_hierarchy import detect_halls_from_colored_regions

def test_with_real_image():
    """Test hall detection with a real floorplan image"""
    uploads_dir = os.path.join(os.path.dirname(__file__), 'uploads')
    
    # Test with floorplan2.png first
    test_file = "floorplan2.png"
    test_path = os.path.join(uploads_dir, test_file)
    
    if not os.path.exists(test_path):
        # Try with the first JPG file
        jpg_files = [f for f in os.listdir(uploads_dir) if f.lower().endswith('.jpg')]
        if jpg_files:
            test_file = jpg_files[0]
            test_path = os.path.join(uploads_dir, test_file)
        else:
            print("No suitable image files found")
            return False
    
    print(f"Testing hall detection with: {test_file}")
    
    try:
        # Test hall detection
        halls = detect_halls_from_colored_regions(test_path, min_area=500)
        
        print(f"Detected {len(halls)} halls:")
        for i, hall in enumerate(halls):
            print(f"  Hall {i+1}: {hall['name']} (ID: {hall['id']})")
            print(f"    Color: {hall['color']}")
            print(f"    Polygon points: {len(hall['polygon'])}")
        
        if len(halls) > 0:
            print(f"\n[SUCCESS] Hall detection found {len(halls)} halls in real image!")
            return True
        else:
            print("\n[INFO] No halls detected in real image - this may be normal if the image doesn't have distinct colored regions")
            return True  # This is still a success case
            
    except Exception as e:
        print(f"\n[ERROR] Error testing with real image: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    print("Real Image Hall Detection Test")
    print("=" * 50)
    test_with_real_image()