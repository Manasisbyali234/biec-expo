# Hall Detection & Floorplan Upload Guide

## Overview
The system now supports automatic hall detection and individual hall floorplan uploads with automatic booth detection.

## Features Fixed

### 1. Hall Polygon Clicking ✅
- Hall polygons are now clickable
- Clicking triggers the hall selection for floorplan upload
- Visual feedback when hovering over hall polygons

### 2. Automatic Hall Detection ✅
- Upload a primary BIEC floorplan image
- System automatically detects 4 halls (A, B, C, D)
- Creates clickable polygons for each hall

### 3. Individual Hall Floorplan Upload ✅
- Select a hall from the dropdown or click on hall polygon
- Upload floorplan image for that specific hall
- Automatic booth detection within the hall area
- Booths are automatically numbered (e.g., HALL-A-001, HALL-A-002)

### 4. Automatic Booth Detection ✅
- When uploading hall floorplans, booths are automatically detected
- Uses OpenCV-based detection with fallback methods
- Booths are properly scaled and positioned
- Automatic numbering and sizing

## How to Use

### Step 1: Upload Primary BIEC Floorplan
1. Open Floor Plan Builder
2. Click "Upload Primary Floorplan" button
3. Select your main BIEC floorplan image
4. System will detect halls and create clickable polygons

### Step 2: Upload Individual Hall Floorplans
1. **Method A - Dropdown**: Select hall from "Select Hall to Upload" dropdown
2. **Method B - Click**: Click directly on a hall polygon on the canvas
3. Upload the specific hall's floorplan image
4. System automatically detects booths in that hall
5. Booths are numbered and positioned automatically

### Step 3: Preview and Edit
1. Use "Preview with Auto-Detection" to see results before saving
2. Use "Save with Auto-Detection" to save the hall floorplan
3. Switch between halls to upload multiple hall floorplans
4. Use "Preview Existing Floorplan" to view saved hall floorplans

## Technical Details

### Hall Detection Algorithm
- Creates 4 default halls in a 2x2 grid layout
- Hall A (top-left), Hall B (top-right), Hall C (bottom-left), Hall D (bottom-right)
- Each hall gets a unique color and clickable polygon

### Booth Detection Algorithm
- Uses OpenCV-based rectangle detection
- Fallback to grid-based booth generation
- Automatic sizing based on hall dimensions
- Smart booth numbering system

### File Structure
```
backend/
├── auto_hall_detection.py     # Main hall detection logic
├── app.py                     # API endpoints
└── routes/
    └── hall_routes.py         # Hall management routes

frontend/
├── components/
│   ├── admin/FloorPlanBuilder.tsx  # Main builder interface
│   ├── canvas/Canvas.tsx           # Canvas with hall clicking
│   └── floorplan/BIECFloorPlan.tsx # BIEC hall display
```

## API Endpoints

### Hall Detection
- `POST /detect-halls-from-upload` - Detect halls from uploaded image
- `POST /detect-booths-in-hall` - Detect booths within specific hall area
- `POST /detect-from-upload` - General booth detection

### Hall Management
- `GET /api/halls` - List all halls
- `POST /api/halls` - Create new hall
- `PUT /api/halls/:id` - Update hall

## Testing

Run the test script to verify functionality:
```bash
cd backend
python test_hall_detection.py
```

## Troubleshooting

### Hall Polygons Not Clickable
- Check browser console for JavaScript errors
- Ensure Canvas component is properly loaded
- Verify hall polygons have `isDetectedHall` property

### Booth Detection Not Working
- Check backend logs for detection errors
- Verify image upload was successful
- Try different image formats (PNG, JPG)

### Hall Selection Not Working
- Clear browser cache
- Check network requests in browser dev tools
- Verify backend is running on port 5000

## Next Steps

1. **Enhanced Detection**: Improve booth detection accuracy
2. **Hall Templates**: Add predefined hall layouts
3. **Batch Upload**: Support multiple hall uploads at once
4. **Export Features**: Export individual hall floorplans
5. **Integration**: Connect with booking/reservation systems

## Support

If you encounter issues:
1. Check browser console for errors
2. Check backend logs
3. Run the test script
4. Verify all dependencies are installed
5. Ensure MongoDB is running