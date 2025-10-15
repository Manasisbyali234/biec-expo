import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Ensure default marker icons resolve (optional safety)
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl:
    'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Build transform helpers compatible with previous FloorPlanMap
function buildTransform(map: L.Map, imageBounds?: [[number, number], [number, number]]) {
  const zoom = map.getZoom();
  const bounds = imageBounds ? L.latLngBounds(imageBounds) : null;

  const project = (lat: number, lng: number, z: number = zoom) => map.project(L.latLng(lat, lng), z);
  const unproject = (point: any, z: number = zoom) => {
    const p = L.point(
      point.x ?? point[0] ?? point.lng ?? 0,
      point.y ?? point[1] ?? point.lat ?? 0
    );
    return map.unproject(p, z);
  };

  const overlayXYToLatLng = (x: number, y: number, width: number, height: number) => {
    if (!bounds || !width || !height) return null;

    const sw = bounds.getSouthWest();
    const ne = bounds.getNorthEast();

    const pSW = project(sw.lat, sw.lng);
    const pNE = project(ne.lat, ne.lng);

    const pNW = L.point(pSW.x, pNE.y);
    const pSE = L.point(pNE.x, pSW.y);

    const u = x / width;
    const v = y / height;

    const px = pNW.x + u * (pSE.x - pNW.x);
    const py = pNW.y + v * (pSE.y - pNW.y);

    return unproject({ x: px, y: py });
  };

  const overlayXYToContainerPoint = (x: number, y: number, width: number, height: number) => {
    const ll = overlayXYToLatLng(x, y, width, height);
    if (!ll) return null as any;
    return map.latLngToContainerPoint(ll);
  };

  return {
    map,
    zoom,
    size: map.getSize(),
    metersPerPixel: (lat = map.getCenter().lat, z = zoom) =>
      156543.03392 * Math.cos((lat * Math.PI) / 180) / Math.pow(2, z),
    latLngToContainerPoint: (lat: number, lng: number) =>
      map.latLngToContainerPoint(L.latLng(lat, lng)),
    containerPointToLatLng: (x: number, y: number) =>
      map.containerPointToLatLng(L.point(x, y)),
    project,
    unproject,
    overlayBounds: bounds,
    overlay: {
      xyToLatLng: overlayXYToLatLng,
      xyToContainerPoint: overlayXYToContainerPoint,
    },
  };
}

export interface PlainLeafletMapProps {
  drawBooths: (ctx: CanvasRenderingContext2D, transform: any, halls?: { id: string; name: string; polygon: [number, number][]; color?: string }[]) => void;
  imageBounds?: [[number, number], [number, number]];
  center?: [number, number];
  zoom?: number;
  onBoothHover?: (booth: any) => void;
  onBoothClick?: (booth: any) => void;
  halls?: { id: string; name: string; polygon: [number, number][]; color?: string }[];
  onHallClick?: (hall: { id: string; name: string; polygon: [number, number][]; color?: string }) => void;
  enableDrawPolygon?: boolean;
  onPolygonComplete?: (polygon: [number, number][]) => void;
  // Editing mode props
  isEditingMode?: boolean;
  selectedBoothId?: string | null;
  selectedHallId?: string | null;
  onBoothSelect?: (boothId: string) => void;
  onHallSelect?: (hallId: string) => void;
  onAddBooth?: (x: number, y: number) => void;
}

const PlainLeafletMap: React.FC<PlainLeafletMapProps> = ({
  drawBooths,
  imageBounds,
  center = [12.9716, 77.5946],
  zoom = 16,
  onBoothHover,
  onBoothClick,
  halls,
  onHallClick,
  enableDrawPolygon,
  onPolygonComplete,
  isEditingMode = false,
  selectedBoothId,
  selectedHallId,
  onBoothSelect,
  onHallSelect,
  onAddBooth,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const cleanupTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Clear any pending cleanup
    if (cleanupTimeoutRef.current) {
      clearTimeout(cleanupTimeoutRef.current);
      cleanupTimeoutRef.current = null;
    }

    // Clear any existing map instance with proper cleanup
    if (mapRef.current) {
      try {
        mapRef.current.off();
        mapRef.current.remove();
      } catch (e) {
        console.warn('Error removing map:', e);
      }
      mapRef.current = null;
    }

    // Small delay to ensure DOM is ready
    cleanupTimeoutRef.current = setTimeout(() => {
      if (!containerRef.current) return;

      // Init map
      const map = L.map(containerRef.current, {
        center,
        zoom,
        zoomControl: true,
        doubleClickZoom: false,
      });
      mapRef.current = map;

      // Base layer - Carto Light (No labels)
      L.tileLayer('https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
      }).addTo(map);

      // Labels layer - Carto Labels only
      L.tileLayer('https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}{r}.png', {
        subdomains: 'abcd',
        maxZoom: 20,
        pane: 'shadowPane' // Place labels above base but below overlays
      }).addTo(map);

      // Optional hall polygons layer for bounds fitting only (rendered on canvas)
      let hallLayer: L.LayerGroup | null = null;
      if (halls && halls.length) {
        hallLayer = L.layerGroup();
        const allPoints: L.LatLngExpression[] = [];
        halls.forEach((h) => {
          // Invisible polygon just for bounds
          const poly = L.polygon(h.polygon, {
            color: 'transparent',
            weight: 0,
            fillOpacity: 0,
          });
          (hallLayer as L.LayerGroup).addLayer(poly);
          // collect points to fit bounds
          h.polygon.forEach(([lat, lng]) => allPoints.push([lat, lng]));
        });
        hallLayer.addTo(map);
        // Auto-zoom to show all halls
        if (allPoints.length) {
          try {
            const b = L.latLngBounds(allPoints as any);
            map.fitBounds(b, { padding: [20, 20] });
          } catch {}
        }
      }

      // Canvas overlay in overlay pane
      const canvas = L.DomUtil.create('canvas', 'leaflet-custom-canvas') as HTMLCanvasElement;
      const size = map.getSize();
      canvas.width = size.x;
      canvas.height = size.y;
      canvas.style.position = 'absolute';
      canvas.style.top = '0';
      canvas.style.left = '0';
      canvas.style.pointerEvents = onBoothHover || onBoothClick || onHallClick ? 'auto' : 'none';
      map.getPanes().overlayPane.appendChild(canvas);
      canvasRef.current = canvas;

      const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;

      const getBoothAtPoint = (e: MouseEvent) => {
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const boothBounds = (canvas as any).boothBounds || [];
        for (const bounds of boothBounds) {
          if (x >= bounds.x && x <= bounds.x + bounds.width &&
              y >= bounds.y && y <= bounds.y + bounds.height) {
            return bounds.element;
          }
        }
        return null;
      };

      const getHallAtPoint = (e: MouseEvent) => {
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const hallBounds = (canvas as any).hallBounds || [];
        for (const bounds of hallBounds) {
          if (x >= bounds.x && x <= bounds.x + bounds.width &&
              y >= bounds.y && y <= bounds.y + bounds.height) {
            return bounds.element;
          }
        }
        return null;
      };

      const handleClick = (e: MouseEvent) => {
        if (isEditingMode) {
          // In editing mode, handle selection
          const hall = getHallAtPoint(e);
          if (hall && onHallSelect) {
            onHallSelect(hall.id);
            return;
          }
          const booth = getBoothAtPoint(e);
          if (booth && onBoothSelect) {
            onBoothSelect(booth.id);
          }
        } else {
          // Normal mode
          const hall = getHallAtPoint(e);
          if (hall && onHallClick) {
            onHallClick(hall);
            return;
          }
          const booth = getBoothAtPoint(e);
          if (booth && onBoothClick) {
            onBoothClick(booth);
          }
        }
      };

      const handleMouseMove = (e: MouseEvent) => {
        const booth = getBoothAtPoint(e);
        if (onBoothHover) {
          onBoothHover(booth);
        }
      };

      const handleMouseOut = () => {
        if (onBoothHover) {
          onBoothHover(null);
        }
      };

      if (onBoothClick || onHallClick) canvas.addEventListener('click', handleClick);
      if (onBoothHover) {
        canvas.addEventListener('mousemove', handleMouseMove);
        canvas.addEventListener('mouseout', handleMouseOut);
      }

      const redraw = () => {
        try {
          if (!mapRef.current || !canvasRef.current) return;
          const sz = mapRef.current.getSize();
          canvasRef.current.width = sz.x;
          canvasRef.current.height = sz.y;
          ctx.clearRect(0, 0, sz.x, sz.y);
          const transform = buildTransform(mapRef.current, imageBounds);
          drawBooths(ctx, transform, halls);
        } catch (e) {
          console.warn('Error during redraw:', e);
        }
      };

      map.on('move', redraw);
      map.on('zoom', redraw);
      map.on('resize', redraw);

      // Drag-and-drop for adding new booths in editing mode
      let isDragging = false;
      let dragStartPoint: L.Point | null = null;
      let dragEndPoint: L.Point | null = null;

      const handleMouseDown = (e: MouseEvent) => {
        if (!isEditingMode || !onAddBooth) return;

        // Only start drag if not clicking on existing booth/hall
        const hall = getHallAtPoint(e);
        const booth = getBoothAtPoint(e);
        if (hall || booth) return;

        const rect = canvas.getBoundingClientRect();
        dragStartPoint = L.point(e.clientX - rect.left, e.clientY - rect.top);
        isDragging = true;
        e.preventDefault();
      };

      const handleMouseUp = (e: MouseEvent) => {
        if (!isDragging || !dragStartPoint || !onAddBooth) return;

        const rect = canvas.getBoundingClientRect();
        dragEndPoint = L.point(e.clientX - rect.left, e.clientY - rect.top);

       // Convert to relative coordinates within the canvas
       const canvasSize = { width: canvas.width, height: canvas.height };
       const relativeX = dragStartPoint.x / canvasSize.width;
       const relativeY = dragStartPoint.y / canvasSize.height;

       // Scale to typical canvas coordinates (1200x800 is a common size)
       const x = relativeX * 1200;
       const y = relativeY * 800;

       onAddBooth(x, y);

        isDragging = false;
        dragStartPoint = null;
        dragEndPoint = null;
        e.preventDefault();
      };

      if (isEditingMode && onAddBooth) {
        canvas.addEventListener('mousedown', handleMouseDown);
        canvas.addEventListener('mouseup', handleMouseUp);
      }

      // Simple polygon drawing: click to add points, double-click to finish
      let drawing: L.Polyline | null = null;
      let drawPoints: L.LatLng[] = [];

      const clickAddPoint = (e: L.LeafletMouseEvent) => {
        if (!enableDrawPolygon) return;
        drawPoints.push(e.latlng);
        if (!drawing) {
          drawing = L.polyline(drawPoints, { color: '#ef4444', weight: 2 }).addTo(map);
        } else {
          drawing.setLatLngs(drawPoints);
        }
      };

      const dblClickFinish = () => {
        if (!enableDrawPolygon) return;
        if (drawPoints.length >= 3) {
          const polygonLatLngs = drawPoints.map((p) => [p.lat, p.lng]) as [number, number][];
          if (onPolygonComplete) onPolygonComplete(polygonLatLngs);
        }
        if (drawing) {
          map.removeLayer(drawing);
          drawing = null;
        }
        drawPoints = [];
      };

      if (enableDrawPolygon) {
        map.on('click', clickAddPoint);
        map.on('dblclick', dblClickFinish);
        map.doubleClickZoom.disable();
      }

      redraw();
    }, 50);

    return () => {
      if (cleanupTimeoutRef.current) {
        clearTimeout(cleanupTimeoutRef.current);
        cleanupTimeoutRef.current = null;
      }
      try {
        map.off('move', redraw);
        map.off('zoom', redraw);
        map.off('resize', redraw);
        if (canvas) {
          canvas.removeEventListener('click', handleClick);
          canvas.removeEventListener('mousemove', handleMouseMove);
          canvas.removeEventListener('mouseout', handleMouseOut);
          canvas.removeEventListener('mousedown', handleMouseDown);
          canvas.removeEventListener('mouseup', handleMouseUp);
        }
        if (enableDrawPolygon) {
          map.off('click', clickAddPoint);
          map.off('dblclick', dblClickFinish);
          map.doubleClickZoom.enable();
        }
        if (canvasRef.current && canvasRef.current.parentNode) {
          canvasRef.current.parentNode.removeChild(canvasRef.current);
        }
        if (hallLayer) {
          hallLayer.clearLayers();
          if (map.hasLayer(hallLayer)) {
            map.removeLayer(hallLayer);
          }
        }
        canvasRef.current = null;
        map.off();
        map.remove();
        mapRef.current = null;
      } catch (e) {
        console.warn('Error during map cleanup:', e);
      }
    };
  }, [
    center.toString(),
    zoom,
    imageBounds ? JSON.stringify(imageBounds) : '',
    drawBooths,
    JSON.stringify(halls || []),
    !!onHallClick,
    !!onBoothClick,
    enableDrawPolygon,
    !!onPolygonComplete
  ]);

  return (
    <div style={{ height: '100%', width: '100%' }}>
      <div ref={containerRef} style={{ height: '100%', width: '100%' }} />
    </div>
  );
};

export default PlainLeafletMap;