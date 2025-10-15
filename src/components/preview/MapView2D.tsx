import React, { useCallback } from 'react';
// import FloorPlanMap from '../../components/FloorPlanMap';
import PlainLeafletMap from '../../components/PlainLeafletMap';
import { useCanvasStore } from '../../store/canvasStore';
import type { AnyCanvasElement, BoothElement } from '../../types/canvas';

// BIEC Halls exact coordinates (SW -> NE)
const DEFAULT_IMAGE_BOUNDS: [[number, number], [number, number]] = (
  [[13.06167, 77.47472], [13.06355, 77.47574]]
);

// Compute rectangle corners with rotation around center
function getRotatedRectPoints(x: number, y: number, w: number, h: number, rotationDeg: number) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rad = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const corners = [
    { x: x,     y: y     }, // top-left
    { x: x + w, y: y     }, // top-right
    { x: x + w, y: y + h }, // bottom-right
    { x: x,     y: y + h }, // bottom-left
  ];

  return corners.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    return {
      x: cx + dx * cos - dy * sin,
      y: cy + dx * sin + dy * cos,
    };
  });
}

export interface MapView2DProps {
  // Optional override for real-world bounds (SW -> NE)
  imageBounds?: [[number, number], [number, number]];
  // Optional map center and zoom
  center?: [number, number];
  zoom?: number;
  halls?: { id: string; name: string; polygon: [number, number][]; color?: string }[];
  onHallClick?: (hall: { id: string; name: string; polygon: [number, number][]; color?: string }) => void;
  enableDrawPolygon?: boolean;
  onPolygonComplete?: (polygon: [number, number][]) => void;
  isEditingMode?: boolean;
  selectedBoothId?: string | null;
  selectedHallId?: string | null;
  onBoothSelect?: (boothId: string) => void;
  onHallSelect?: (hallId: string) => void;
  onAddBooth?: (x: number, y: number) => void;
  onMapClick?: (latlng: { lat: number; lng: number }) => void;
}

export const MapView2D: React.FC<MapView2DProps> = ({ 
  imageBounds = DEFAULT_IMAGE_BOUNDS, center, zoom, halls, onHallClick, enableDrawPolygon, onPolygonComplete,
  isEditingMode,
  selectedBoothId,
  selectedHallId,
  onBoothSelect,
  onHallSelect,
  onMapClick,
}) => {
  const { elements, canvasSize } = useCanvasStore();

  const drawBooths = useCallback((ctx: CanvasRenderingContext2D, transform: any, halls?: { id: string; name: string; polygon: [number, number][]; color?: string }[], map?: L.Map) => {
    const { overlay, overlayBounds } = transform;
    if (!overlayBounds) {
      // Warn if no georeferencing provided
      ctx.fillStyle = 'rgba(255,0,0,0.7)';
      ctx.font = '14px Arial';
      ctx.fillText('imageBounds not set', 12, 24);
      return;
    }

    // Initialize bounds arrays on canvas
    (ctx.canvas as any).boothBounds = [];
    (ctx.canvas as any).hallBounds = [];
    (ctx.canvas as any).polygonBounds = [];

    if (isEditingMode && map) {
      (ctx.canvas as any)._clickListener = (e: MouseEvent) => {
        const point = map.mouseEventToContainerPoint(e);
        
        // Check if a polygon was clicked
        for (const polygon of (ctx.canvas as any).polygonBounds || []) {
          if (point.x >= polygon.x && point.x <= polygon.x + polygon.width && point.y >= polygon.y && point.y <= polygon.y + polygon.height) {
            onHallClick?.({ id: polygon.element.id, name: polygon.element.customProperties?.hallName || 'Hall', polygon: [] });
            return;
          }
        }
        // Check if a hall was clicked
        for (const hall of (ctx.canvas as any).hallBounds) {
          if (point.x >= hall.x && point.x <= hall.x + hall.width && point.y >= hall.y && point.y <= hall.y + hall.height) {
            onHallSelect?.(hall.element.id);
            return;
          }
        }
        // Check if a booth was clicked
        for (const booth of (ctx.canvas as any).boothBounds) {
          if (point.x >= booth.x && point.x <= booth.x + booth.width && point.y >= booth.y && point.y <= booth.y + booth.height) {
            onBoothSelect?.(booth.element.id);
            return;
          }
        }
        onMapClick?.(map.mouseEventToLatLng(e));
      };
    }

    // Draw halls first (so booths appear on top)
    if (halls) {
      halls.forEach((h) => {
        // Convert lat/lng polygon to screen points
        const screenPts = h.polygon
          .map(([lat, lng]) => transform.latLngToContainerPoint(lat, lng))
          .filter(Boolean);
        if (screenPts.length < 3) return;

        // Draw polygon
        ctx.beginPath();
        ctx.moveTo(screenPts[0].x, screenPts[0].y);
        for (let i = 1; i < screenPts.length; i++) {
          ctx.lineTo(screenPts[i].x, screenPts[i].y);
        }
        ctx.closePath();

        // Fill and stroke
        const isSelected = isEditingMode && h.id === selectedHallId;
        const fillColor = h.color ? h.color : '#1d4ed8';
        const rgbaFill = fillColor.startsWith('#') ? `rgba(${parseInt(fillColor.slice(1,3),16)},${parseInt(fillColor.slice(3,5),16)},${parseInt(fillColor.slice(5,7),16)},0.6)` : 'rgba(29, 78, 216, 0.6)';
        ctx.fillStyle = rgbaFill;
        ctx.fill();
        ctx.lineWidth = isSelected ? 5 : 3;
        ctx.strokeStyle = isSelected ? '#e11d48' : (h.color || '#1d4ed8');
        ctx.stroke();

        // Label: hall name at centroid
        const cx = screenPts.reduce((acc, p) => acc + p.x, 0) / screenPts.length;
        const cy = screenPts.reduce((acc, p) => acc + p.y, 0) / screenPts.length;
        ctx.fillStyle = '#111';
        ctx.font = '12px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(h.name, cx, cy);

        // Store bounds for click detection
        const minX = Math.min(...screenPts.map(p => p.x));
        const maxX = Math.max(...screenPts.map(p => p.x));
        const minY = Math.min(...screenPts.map(p => p.y));
        const maxY = Math.max(...screenPts.map(p => p.y));
        (ctx.canvas as any).hallBounds.push({
          x: minX,
          y: minY,
          width: maxX - minX,
          height: maxY - minY,
          element: h
        });
      });
    }

    // Draw booths from canvas store (ExpoFP style)
    const booths = elements.filter((el: AnyCanvasElement) => el.type === 'booth') as BoothElement[];

    booths.forEach((b) => {
      // Use simple rectangles without complex rotation (like ExpoFP)
      const topLeft = overlay.xyToContainerPoint(b.x, b.y, canvasSize.width, canvasSize.height);
      const bottomRight = overlay.xyToContainerPoint(b.x + b.width, b.y + b.height, canvasSize.width, canvasSize.height);
      if (!topLeft || !bottomRight) return;

      const screenX = topLeft.x;
      const screenY = topLeft.y;
      const screenW = bottomRight.x - topLeft.x;
      const screenH = bottomRight.y - topLeft.y;

      // ExpoFP-style booth colors (more solid, professional)
      let fillColor: string, borderColor: string;
      const isSelected = isEditingMode && b.id === selectedBoothId;
      switch (b.status) {
        case 'sold':
          fillColor = '#3B82F6'; // Blue like ExpoFP sold
          borderColor = '#1E40AF';
          break;
        case 'reserved':
          fillColor = '#10B981'; // Green like ExpoFP on-hold/reserved
          borderColor = '#047857';
          break;
        default: // available
          fillColor = '#F3F4F6'; // Light gray like ExpoFP available
          borderColor = '#9CA3AF';
      }

      // Draw booth rectangle
      ctx.fillStyle = fillColor;
      ctx.fillRect(screenX, screenY, screenW, screenH);

      // Thin border like ExpoFP
      ctx.strokeStyle = isSelected ? '#e11d48' : borderColor;
      ctx.lineWidth = isSelected ? 3 : 1;
      ctx.strokeRect(screenX, screenY, screenW, screenH);

      // Booth label (bold, centered, like ExpoFP)
      const cx = screenX + screenW / 2;
      const cy = screenY + screenH / 2;
      ctx.fillStyle = '#111111';
      ctx.font = 'bold 14px Arial';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.number || '', cx, cy);

      // Store bounds for click detection
      (ctx.canvas as any).boothBounds.push({
        x: screenX,
        y: screenY,
        width: screenW,
        height: screenH,
        element: b
      });
    });

    // Draw polygon shapes from canvas store
    const polygonShapes = elements.filter((el: AnyCanvasElement) => 
      el.type === 'shape' && (el as any).shapeType === 'polygon'
    );

    console.log('MapView2D: Total elements:', elements.length);
    console.log('MapView2D: Polygon shapes found:', polygonShapes.length, polygonShapes);

    polygonShapes.forEach((shape: any) => {
      console.log('MapView2D: Processing polygon:', shape.id, 'points:', shape.points?.length);
      if (!shape.points || shape.points.length < 6) {
        console.log('MapView2D: Skipping polygon - insufficient points');
        return; // Need at least 3 points (x,y pairs)
      }

      // Convert polygon points to screen coordinates
      const screenPoints: { x: number; y: number }[] = [];
      for (let i = 0; i < shape.points.length; i += 2) {
        const px = shape.x + shape.points[i];
        const py = shape.y + shape.points[i + 1];
        const screenPt = overlay.xyToContainerPoint(px, py, canvasSize.width, canvasSize.height);
        if (screenPt) {
          screenPoints.push(screenPt);
        }
      }

      console.log('MapView2D: Screen points for polygon:', screenPoints.length, screenPoints);
      if (screenPoints.length < 3) {
        console.log('MapView2D: Skipping polygon - insufficient screen points');
        return;
      }

      // Draw polygon
      ctx.beginPath();
      ctx.moveTo(screenPoints[0].x, screenPoints[0].y);
      for (let i = 1; i < screenPoints.length; i++) {
        ctx.lineTo(screenPoints[i].x, screenPoints[i].y);
      }
      ctx.closePath();

      // Fill and stroke with clickable styling
      ctx.fillStyle = shape.fill || 'rgba(255, 165, 0, 0.4)';
      ctx.fill();
      ctx.strokeStyle = shape.stroke || '#FF6B35';
      ctx.lineWidth = shape.strokeWidth || 3;
      ctx.stroke();

      // Store bounds for click detection
      const minX = Math.min(...screenPoints.map(p => p.x));
      const maxX = Math.max(...screenPoints.map(p => p.x));
      const minY = Math.min(...screenPoints.map(p => p.y));
      const maxY = Math.max(...screenPoints.map(p => p.y));
      (ctx.canvas as any).polygonBounds.push({
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
        element: shape
      });

      // Draw label
      const labelText = shape.customProperties?.hallName || shape.label || shape.name || `Hall ${shape.id?.slice(-1) || ''}`;
      if (screenPoints.length > 0) {
        const cx = screenPoints.reduce((acc, p) => acc + p.x, 0) / screenPoints.length;
        const cy = screenPoints.reduce((acc, p) => acc + p.y, 0) / screenPoints.length;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        const textMetrics = ctx.measureText(labelText);
        ctx.fillRect(cx - textMetrics.width/2 - 4, cy - 8, textMetrics.width + 8, 16);
        ctx.fillStyle = '#000000';
        ctx.font = 'bold 14px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelText, cx, cy);
      }
    });
  }, [elements, canvasSize, isEditingMode, selectedBoothId, selectedHallId, onBoothSelect, onHallSelect, onMapClick]);

  return (
    <PlainLeafletMap
      drawBooths={drawBooths}
      imageBounds={imageBounds}
      center={center}
      zoom={zoom}
      halls={halls}
      onHallClick={onHallClick}
      enableDrawPolygon={enableDrawPolygon}
      onPolygonComplete={onPolygonComplete}
      isEditingMode={isEditingMode}
    />
  );
};

export default MapView2D;