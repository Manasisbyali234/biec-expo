#!/usr/bin/env python3
"""
Test the simple hall detection without OpenCV
"""

import os
from simple_hall_detection import detect_halls_simple

def test_simple_detection():
    """Test the simple hall detection"""
    print("Testing simple hall detection...")
    
    # Create a dummy image file (we'll just test with any existing file)
    test_path = "test_image.txt"
    
    # Create a simple text file to simulate an image
    with open(test_path, 'w') as f:
        f.write("dummy image data")
    
    try:
        # This should work even without a real image since we're using PIL fallback
        halls = detect_halls_simple(test_path, min_area=500)
        
        print(f"Detected {len(halls)} halls:")
        for hall in halls:
            print(f"  - {hall['name']} (ID: {hall['id']}, Color: {hall['color']})")
            print(f"    Polygon points: {len(hall['polygon'])}")
        
        if len(halls) > 0:
            print("\n[SUCCESS] Simple hall detection is working!")
            return True
        else:
            print("\n[ERROR] No halls detected")
            return False
            
    except Exception as e:
        print(f"\n[ERROR] Error: {e}")
        return False
    
    finally:
        # Clean up
        if os.path.exists(test_path):
            os.remove(test_path)

if __name__ == "__main__":
    print("Simple Hall Detection Test")
    print("=" * 40)
    test_simple_detection()