#!/usr/bin/env python3
"""
Test script for hall detection functionality
"""

import os
import sys
import cv2
import numpy as np
from detection_hierarchy import detect_halls_from_colored_regions

def create_test_image():
    """Create a simple test image with colored regions"""
    # Create a 800x600 test image
    img = np.ones((600, 800, 3), dtype=np.uint8) * 255  # White background
    
    # Add some colored rectangles to simulate halls
    # Red hall
    cv2.rectangle(img, (50, 50), (350, 250), (0, 0, 200), -1)
    
    # Green hall  
    cv2.rectangle(img, (400, 50), (750, 250), (0, 200, 0), -1)
    
    # Blue hall
    cv2.rectangle(img, (50, 300), (350, 550), (200, 0, 0), -1)
    
    # Yellow hall
    cv2.rectangle(img, (400, 300), (750, 550), (0, 200, 200), -1)
    
    return img

def test_hall_detection():
    """Test the hall detection function"""
    print("Testing hall detection...")
    
    # Create test image
    test_img = create_test_image()
    test_path = "test_floorplan.png"
    
    # Save test image
    cv2.imwrite(test_path, test_img)
    print(f"Created test image: {test_path}")
    
    try:
        # Test hall detection
        halls = detect_halls_from_colored_regions(test_path, min_area=500)
        
        print(f"\nDetected {len(halls)} halls:")
        for i, hall in enumerate(halls):
            print(f"  Hall {i+1}: {hall['name']} - {len(hall['polygon'])} points")
            print(f"    Color: {hall['color']}")
            print(f"    Polygon: {hall['polygon'][:3]}..." if len(hall['polygon']) > 3 else f"    Polygon: {hall['polygon']}")
        
        if len(halls) > 0:
            print("\n✅ Hall detection is working!")
        else:
            print("\n❌ No halls detected - this indicates an issue with the detection algorithm")
            
    except Exception as e:
        print(f"\n❌ Error during hall detection: {e}")
        import traceback
        traceback.print_exc()
    
    finally:
        # Clean up test file
        if os.path.exists(test_path):
            os.remove(test_path)
            print(f"\nCleaned up test file: {test_path}")

def test_with_real_image():
    """Test with a real floorplan image if available"""
    uploads_dir = os.path.join(os.path.dirname(__file__), 'uploads')
    
    if not os.path.exists(uploads_dir):
        print("No uploads directory found")
        return
    
    # Look for any image files
    image_files = []
    for file in os.listdir(uploads_dir):
        if file.lower().endswith(('.png', '.jpg', '.jpeg')):
            image_files.append(file)
    
    if not image_files:
        print("No image files found in uploads directory")
        return
    
    # Test with the first image found
    test_file = image_files[0]
    test_path = os.path.join(uploads_dir, test_file)
    
    print(f"\nTesting with real image: {test_file}")
    
    try:
        halls = detect_halls_from_colored_regions(test_path, min_area=500)
        
        print(f"Detected {len(halls)} halls in real image:")
        for i, hall in enumerate(halls):
            print(f"  Hall {i+1}: {hall['name']} - {len(hall['polygon'])} points")
        
        if len(halls) == 0:
            print("No halls detected in real image. This could be normal if the image doesn't have distinct colored regions.")
            
    except Exception as e:
        print(f"Error testing with real image: {e}")

if __name__ == "__main__":
    print("Hall Detection Test")
    print("=" * 50)
    
    # Test with synthetic image
    test_hall_detection()
    
    # Test with real image if available
    test_with_real_image()
    
    print("\nTest complete!")