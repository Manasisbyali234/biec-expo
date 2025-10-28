import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { floorPlanAPI, hallAPI } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { useCanvasStore } from '../../store/canvasStore';
import { BoothElement, TextElement, ShapeElement } from '../../types/canvas';
import { BIECFloorPlan } from '../floorplan/BIECFloorPlan';
import { HallFloorPlan } from '../floorplan/HallFloorPlan';
import { Canvas } from '../canvas/Canvas';
import { FontAwesomeIcon } from '../icons/FontAwesomeIcon';
import { PropertiesPanel } from '../panels/PropertiesPanel';
import { ToolsPanel } from '../panels/ToolsPanel';
import { FloorPlanViewer3D } from '../viewer/FloorPlanViewer3D';
import { AreaMapSelector } from './AreaMapSelector';

import { uploadAndDetect } from '../detectionGlue';

interface AreaMap {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  created: string;
}

export const FloorPlanBuilder: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const {
    elements,
    addElement,
    updateElement,
    resetCanvas,
    activeTool,
    grid,
    zoom,
    setCanvasSize,
    canvasSize,
    backgroundImage,
    setBackgroundImage,
    loadFloorPlan,
    toggleGrid,
    setActiveTool
  } = useCanvasStore();

  const [selectedAreaMap, setSelectedAreaMap] = useState<AreaMap | null>(null);
  const [showAreaMapSelector, setShowAreaMapSelector] = useState(false);
  const [floorPlanName, setFloorPlanName] = useState('');
  const [floorPlanDescription, setFloorPlanDescription] = useState('');
  const [selectedHall, setSelectedHall] = useState<{ id: string; name: string } | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [showHallPreview, setShowHallPreview] = useState(false);
  const [showImagePreview, setShowImagePreview] = useState(false);
  const [biecFloorplan, setBiecFloorplan] = useState<any>(null);
  const [isPublished, setIsPublished] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState('');
  const [showSaveDialog, setShowSaveDialog] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [previewMode, setPreviewMode] = useState<'2d' | '3d'>('2d');

  const [showHallSelector, setShowHallSelector] = useState(false);
  const [detectedHallsForSelection, setDetectedHallsForSelection] = useState<any[]>([]);
  const [drawHallMode, setDrawHallMode] = useState(false);

  const [halls, setHalls] = useState<{ id: string; name: string; polygon: [number, number][]; color?: string }[]>([]);
  const [detectedImageDimensions, setDetectedImageDimensions] = useState<{ width: number; height: number } | null>(null);
  // Default to BIEC, Bengaluru (13°03'45.5"N, 77°28'33.3"E)
  const defaultCenter: [number, number] = [13.062639, 77.475917];
  const defaultZoom = 16;

  // Booth/Hall editing state
  const [selectedBoothId, setSelectedBoothId] = useState<string | null>(null);
  const [selectedEditingHallId, setSelectedEditingHallId] = useState<string | null>(null);
  const [isEditingMode, setIsEditingMode] = useState(false);
  const [boothColor, setBoothColor] = useState('#10b981');
  const [boothSize, setBoothSize] = useState({ width: 120, height: 80 });

  // Sync canvas changes back to map halls
  useEffect(() => {
    const detectedHallElements = elements.filter(el => 
      el.type === 'shape' && 
      el.customProperties?.isDetectedHall
    );
    
    // Get current canvas hall IDs
    const canvasHallIds = detectedHallElements.map(el => el.customProperties.hallId);
    
    // Remove deleted halls from map
    const remainingHalls = halls.filter(hall => {
      // Keep non-detected halls or halls that still exist in canvas
      return !hall.id.includes('hall') || canvasHallIds.includes(hall.id);
    });
    
    // Update existing halls with canvas changes
    const updatedHalls = detectedHallElements.map(el => {
      const hallId = el.customProperties.hallId;
      const existingHall = halls.find(h => h.id === hallId);
      
      if (existingHall && el.points) {
        // Convert canvas polygon back to lat/lng
        const canvasPoints: number[] = [];
        for (let i = 0; i < el.points.length; i += 2) {
          canvasPoints.push(el.x + el.points[i], el.y + el.points[i + 1]);
        }
        
        // Convert to lat/lng using reverse transformation
        const imageBounds = [[13.0608, 77.4738], [13.0643, 77.4780]];
        const [swLat, swLng] = imageBounds[0];
        const [neLat, neLng] = imageBounds[1];
        
        const bg = useCanvasStore.getState().backgroundImage;
        const scaleX = bg?.scale || 1;
        const scaleY = bg?.scale || 1;
        const offsetX = bg?.position?.x || 0;
        const offsetY = bg?.position?.y || 0;
        
        const latLngPolygon: [number, number][] = [];
        for (let i = 0; i < canvasPoints.length; i += 2) {
          const x = (canvasPoints[i] - offsetX) / scaleX;
          const y = (canvasPoints[i + 1] - offsetY) / scaleY;
          
          const imageWidth = detectedImageDimensions?.width || 1000;
          const imageHeight = detectedImageDimensions?.height || 1000;
          const lat = neLat - ((y / imageHeight) * (neLat - swLat));
          const lng = swLng + ((x / imageWidth) * (neLng - swLng));
          latLngPolygon.push([lat, lng]);
        }
        
        return {
          ...existingHall,
          polygon: latLngPolygon,
          color: el.stroke
        };
      }
      return existingHall;
    }).filter(Boolean);
    
    // Combine non-detected halls with updated detected halls
    const finalHalls = [
      ...remainingHalls.filter(h => !canvasHallIds.includes(h.id)),
      ...updatedHalls
    ];
    
    // Update if there are changes
    if (JSON.stringify(finalHalls) !== JSON.stringify(halls)) {
      setHalls(finalHalls);
    }
  }, [elements, halls, detectedImageDimensions]);

  useEffect(() => {
    // Load halls first
    loadHalls();
    
    if (id === 'new') {
      resetCanvas();
      setFloorPlanName(`Floor Plan ${new Date().toLocaleDateString()}`);
      // Skip area map selector, go directly to canvas
      setCanvasSize(1200, 800);
      setSelectedAreaMap({
        id: 'default',
        name: 'Default Canvas',
        url: '',
        width: 1200,
        height: 800,
        created: new Date().toISOString()
      });
    } else if (id) {
      loadExistingFloorPlan(id);
    }

    // Add event listener for hall polygon clicks
    const handleHallPolygonClick = (e: CustomEvent) => {
      const { hallId, hallName } = e.detail;
      handleHallSelect(hallId, hallName);
    };

    window.addEventListener('hall-polygon-click', handleHallPolygonClick as EventListener);
    
    return () => {
      window.removeEventListener('hall-polygon-click', handleHallPolygonClick as EventListener);
    };
  }, [id, resetCanvas]);

  const handleHallsDetected = (detectedHalls: any[]) => {
    // Convert detected halls to the format expected by the component
    const formattedHalls = detectedHalls.map(hall => ({
      id: hall.id,
      name: hall.name,
      polygon: hall.polygon,
      color: hall.color || '#10b981'
    }));

    setHalls(formattedHalls);
    console.log(`Loaded ${formattedHalls.length} detected halls:`, formattedHalls);
  };

  const loadHalls = async () => {
    try {
      const result = await hallAPI.getHalls();
      if (result.success && result.data.halls && result.data.halls.length > 0) {
        const formattedHalls = result.data.halls.map(hall => ({
          id: hall.id,
          name: hall.name,
          polygon: hall.polygon || [],
          color: hall.color || '#10b981'
        }));
        setHalls(formattedHalls);
        console.log(`Loaded ${formattedHalls.length} halls from database:`, formattedHalls);
      } else {
        console.log('No halls found in database, keeping detected halls');
      }
    } catch (error) {
      console.error('Failed to load halls:', error);
    }
  };

  const loadExistingFloorPlan = async (planId: string) => {
    try {
      const result = await floorPlanAPI.getFloorPlan(planId);
      if (result.success && result.data.floorplan) {
        const plan = result.data.floorplan;
        setFloorPlanName(plan.name);
        setFloorPlanDescription(plan.description || '');
        setIsPublished(plan.status === 'published');
        setBiecFloorplan(plan);
        
        if (plan.state) {
          loadFloorPlan(plan.state);
          
          if (plan.state.backgroundImage) {
            setBackgroundImage(plan.state.backgroundImage);
          }
          
          if (plan.state.elements) {
            const hallElements = plan.state.elements.filter((el: any) => 
              el.type === 'shape' && el.customProperties?.isDetectedHall
            );
            
            if (hallElements.length > 0) {
              const restoredHalls = hallElements.map((el: any) => ({
                id: el.customProperties.hallId,
                name: el.customProperties.hallName,
                polygon: [],
                color: el.stroke
              }));
              setHalls(restoredHalls);
              console.log('Restored halls from floorplan:', restoredHalls);
            }
          }
        }
        
        // Always try to load halls from database
        loadHalls();
      }
    } catch (error) {
      console.error('Failed to load floor plan:', error);
    }
  };

  const handleAreaMapSelected = (map: AreaMap) => {
    setSelectedAreaMap(map);
    setShowAreaMapSelector(false);
    setCanvasSize(map.width, map.height);
  };

  // Booth/Hall editing functions
  const handleBoothSelect = (boothId: string) => {
    setSelectedBoothId(boothId);
    setSelectedEditingHallId(null);
    const booth = elements.find(el => el.id === boothId && el.type === 'booth') as BoothElement;
    if (booth) {
      setBoothColor(booth.fill);
      setBoothSize({ width: booth.width, height: booth.height });
    }
  };

  const handleHallSelect = (hallId: string, hallName: string) => {
    setSelectedHall({ id: hallId, name: hallName });
    setUploadFile(null);
    setShowHallPreview(false);
    setShowImagePreview(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setUploadFile(e.target.files[0]);
    }
  };

  const handlePreviewFloorplan = async () => {
    if (!uploadFile || !selectedHall) return;

    setIsSaving(true);
    setSaveStatus(`Processing floorplan for ${selectedHall.name}...`);

    try {
      const formData = new FormData();
      formData.append('file', uploadFile);

      const uploadResponse = await fetch('http://localhost:5000/upload', {
        method: 'POST',
        body: formData,
      });
      const uploadData = await uploadResponse.json();
      const filename = uploadData.filename;
      const url = `http://localhost:5000/uploads/${filename}`;

      const detectResponse = await fetch('http://localhost:5000/detect-from-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, backend: 'opencv' }),
      });
      const detectData = await detectResponse.json();

      // Get image dimensions to calculate scaling factor
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });

      const imageWidth = img.width;
      const imageHeight = img.height;
      const canvasWidth = 2000; // Default canvas width from store
      const canvasHeight = 1500; // Default canvas height from store

      // Calculate scaling factor for 'fit' mode (same logic as BackgroundImage component)
      const imgRatio = imageWidth / imageHeight;
      const canvasRatio = canvasWidth / canvasHeight;
      let scaleFactor;

      if (canvasRatio > imgRatio) {
        // Canvas is wider than image - fit by height
        scaleFactor = canvasHeight / imageHeight;
      } else {
        // Canvas is taller than image - fit by width
        scaleFactor = canvasWidth / imageWidth;
      }

      const detectedElements = detectData.rects ? detectData.rects.map((rect: any, index: number) => ({
        type: 'booth',
        x: rect[0] * scaleFactor,
        y: rect[1] * scaleFactor,
        width: (rect[2] - rect[0]) * scaleFactor,
        height: (rect[3] - rect[1]) * scaleFactor,
        rotation: 0,
        fill: '#10b981',
        stroke: '#333333',
        strokeWidth: 2,
        draggable: true,
        layer: 1,
        customProperties: {},
        number: `${selectedHall.id.toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
        status: 'available',
        dimensions: {
          imperial: `${Math.round(((rect[2] - rect[0]) * scaleFactor)/30)}' x ${Math.round(((rect[3] - rect[1]) * scaleFactor)/30)}'`,
          metric: `${(((rect[2] - rect[0]) * scaleFactor)/100).toFixed(1)}m x ${(((rect[3] - rect[1]) * scaleFactor)/100).toFixed(1)}m`
        }
      })) : [];

      // Load the background image and detected elements
      resetCanvas();
      setBackgroundImage({
        url,
        opacity: 1,
        fitMode: 'fit',
        locked: true,
        position: { x: 0, y: 0 },
        scale: 1,
        rotation: 0
      });
      detectedElements.forEach((el: any) => addElement(el));

      setSaveStatus('');
      setIsSaving(false);
      setShowImagePreview(true);

    } catch (error) {
      console.error('Error processing floorplan:', error);
      setSaveStatus('Error processing floorplan. Please try again.');
      setIsSaving(false);
    }
  };

  const handleSaveFloorplan = async () => {
    if (!uploadFile || !selectedHall) return;
    
    setIsSaving(true);
    setSaveStatus(`Uploading floorplan for ${selectedHall.name}...`);

    try {
      const formData = new FormData();
      formData.append('file', uploadFile);
      
      const uploadResponse = await fetch('http://localhost:5000/upload', {
        method: 'POST',
        body: formData,
      });
      const uploadData = await uploadResponse.json();
      const filename = uploadData.filename;
      const url = `http://localhost:5000/uploads/${filename}`;

      const detectResponse = await fetch('http://localhost:5000/detect-from-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, backend: 'opencv' }),
      });
      const detectData = await detectResponse.json();

      const detectedElements = detectData.rects ? detectData.rects.map((rect: any, index: number) => ({
        type: 'booth',
        x: rect[0],
        y: rect[1],
        width: rect[2] - rect[0],
        height: rect[3] - rect[1],
        rotation: 0,
        fill: '#10b981',
        stroke: '#333333',
        strokeWidth: 2,
        draggable: true,
        layer: 1,
        customProperties: {},
        number: `${selectedHall.id.toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
        status: 'available',
        dimensions: {
          imperial: `${Math.round((rect[2] - rect[0])/30)}' x ${Math.round((rect[3] - rect[1])/30)}'`,
          metric: `${((rect[2] - rect[0])/100).toFixed(1)}m x ${((rect[3] - rect[1])/100).toFixed(1)}m`
        }
      })) : [];

      const hallData = { url, elements: detectedElements };
      
      if (biecFloorplan) {
        await handleSaveHallFloorPlan(selectedHall.id, hallData);
      } else {
        // Create new BIEC floorplan if doesn't exist
        const newBiec = {
          name: floorPlanName,
          floors: [{
            id: selectedHall.id,
            name: selectedHall.name,
            floorplan: {
              backgroundImage: url,
              elements: detectedElements,
              canvasSize: useCanvasStore.getState().canvasSize
            }
          }]
        };
        const result = await floorPlanAPI.createFloorPlan({
          ...newBiec,
          hall_id: 'main',
          event_id: 'default_event',
          floor: 1,
          status: 'draft',
          state: newBiec
        });
        if (result.success && result.data.floorplan) {
          setBiecFloorplan(result.data.floorplan);
          navigate(`/admin/floor-plans/${result.data.floorplan.id}/edit`, { replace: true });
        }
      }
      
      setSaveStatus(`✅ Floorplan for ${selectedHall.name} saved successfully! Detected ${detectedElements.length} booths.`);
      setUploadFile(null);
      setTimeout(() => {
        setSaveStatus('');
      }, 3000);
    } catch (error) {
      console.error('Upload error:', error);
      setSaveStatus('❌ Upload failed');
      setTimeout(() => setSaveStatus(''), 3000);
    } finally {
      setIsSaving(false);
    }
  };



  const handleUploadFloorplan = async (file: File) => {
    if (!selectedHall) return;

    setIsSaving(true);
    setSaveStatus(`Uploading floorplan for ${selectedHall.name}...`);

    try {
      const formData = new FormData();
      formData.append('file', file);
      
      const uploadResponse = await fetch('http://localhost:5000/upload', {
        method: 'POST',
        body: formData,
      });
      const uploadData = await uploadResponse.json();
      const filename = uploadData.filename;
      const url = `http://localhost:5000/uploads/${filename}`;

      const detectResponse = await fetch('http://localhost:5000/detect-from-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename, backend: 'opencv' }),
      });
      const detectData = await detectResponse.json();

      const detectedElements = detectData.rects ? detectData.rects.map((rect: any, index: number) => ({
        type: 'booth',
        x: rect[0],
        y: rect[1],
        width: rect[2] - rect[0],
        height: rect[3] - rect[1],
        rotation: 0,
        fill: '#10b981',
        stroke: '#333333',
        strokeWidth: 2,
        draggable: true,
        layer: 1,
        customProperties: {},
        number: `${selectedHall.id.toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
        status: 'available',
        dimensions: {
          imperial: `${Math.round((rect[2] - rect[0])/30)}' x ${Math.round((rect[3] - rect[1])/30)}'`,
          metric: `${((rect[2] - rect[0])/100).toFixed(1)}m x ${((rect[3] - rect[1])/100).toFixed(1)}m`
        }
      })) : [];

      const hallData = { url, elements: detectedElements };
      await handleSaveHallFloorPlan(selectedHall.id, hallData);
      setSaveStatus(`✅ Floorplan for ${selectedHall.name} uploaded successfully!`);
      setTimeout(() => setSaveStatus(''), 3000);
    } catch (error) {
      console.error('Upload error:', error);
      setSaveStatus('❌ Upload failed');
      setTimeout(() => setSaveStatus(''), 3000);
    } finally {
      setIsSaving(false);
    }
  };



  const updateBoothColor = (color: string) => {
    if (selectedBoothId) {
      updateElement(selectedBoothId, { fill: color });
      setBoothColor(color);
    }
  };

  const updateBoothSize = (width: number, height: number) => {
    if (selectedBoothId) {
      updateElement(selectedBoothId, { width, height });
      setBoothSize({ width, height });
    }
  };

  const updateHallColor = (color: string) => {
    if (selectedEditingHallId) {
      setHalls(prev => prev.map(hall =>
        hall.id === selectedEditingHallId ? { ...hall, color } : hall
      ));
    }
  };

  const addNewBooth = (x: number, y: number) => {
    const boothNumber = `B-${elements.filter(el => el.type === 'booth').length + 1}`;
    addElement({
      type: 'booth',
      x,
      y,
      width: boothSize.width,
      height: boothSize.height,
      rotation: 0,
      fill: boothColor,
      stroke: '#333333',
      strokeWidth: 2,
      draggable: true,
      layer: 1,
      customProperties: {},
      number: boothNumber,
      status: 'available',
      dimensions: {
        imperial: `${Math.round(boothSize.width/30)}' x ${Math.round(boothSize.height/30)}'`,
        metric: `${(boothSize.width/100).toFixed(1)}m x ${(boothSize.height/100).toFixed(1)}m`
      }
    } as Omit<BoothElement, 'id' | 'selected'>);
  };

  const addSampleElements = () => {
    // Add a sample booth
    addElement({
      type: 'booth',
      x: 100,
      y: 100,
      width: 120,
      height: 80,
      rotation: 0,
      fill: '#FFFFFF',
      stroke: '#333333',
      strokeWidth: 2,
      draggable: true,
      layer: 1,
      customProperties: {},
      number: 'A-101',
      status: 'available',
      dimensions: {
        imperial: '12\' x 8\'',
        metric: '3.6m x 2.4m'
      }
    } as Omit<BoothElement, 'id' | 'selected'>);

    // Add entrance label
    addElement({
      type: 'text',
      x: 50,
      y: 50,
      width: 200,
      height: 40,
      rotation: 0,
      fill: '#2563eb',
      stroke: '',
      strokeWidth: 0,
      draggable: true,
      layer: 2,
      customProperties: {},
      text: 'Main Entrance',
      fontSize: 18,
      fontFamily: 'Arial',
      align: 'center',
      fontStyle: 'bold'
    } as Omit<TextElement, 'id' | 'selected'>);
  };

  const handleSaveHallFloorPlan = async (hallId: string, hallData: any) => {
    if (!user || !biecFloorplan) return;

    setIsSaving(true);
    const hallName = halls.find(h => h.id === hallId)?.name || hallId;
    setSaveStatus(`Saving ${hallName}...`);

    try {
      // Update BIEC floorplan with hall data
      const updatedBiec = {
        ...biecFloorplan,
        floors: [
          ...(biecFloorplan.floors || []).filter((f: any) => f.id !== hallId),
          {
            id: hallId,
            name: hallName,
            floorplan: {
              backgroundImage: hallData.url,
              elements: hallData.elements,
              canvasSize: useCanvasStore.getState().canvasSize
            }
          }
        ]
      };

      const result = await floorPlanAPI.updateFloorPlan(biecFloorplan.id, {
        ...biecFloorplan,
        state: {
          ...biecFloorplan.state,
          floors: updatedBiec.floors
        }
      });
      
      if (result.success) {
        setBiecFloorplan(updatedBiec);
        setSaveStatus(`✅ Floorplan for ${hallName} saved successfully!`);
        setSelectedHall(null); // Return to main BIEC view
        setTimeout(() => setSaveStatus(''), 3000);
      } else {
        setSaveStatus('❌ Save failed');
        setTimeout(() => setSaveStatus(''), 3000);
      }
    } catch (error) {
      console.error('Save error:', error);
      setSaveStatus('❌ Save failed - Check connection');
      setTimeout(() => setSaveStatus(''), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    if (!user) return;

    setIsSaving(true);
    setSaveStatus('Saving...');

    try {
      const floorPlanData = {
        name: floorPlanName,
        description: floorPlanDescription,
        hall_id: selectedHall?.id || 'main',
        event_id: 'default_event',
        floor: 1,
        status: isPublished ? 'published' : 'draft',
        state: {
          elements: elements.map(el => ({
            ...el,
            ...(el.type === 'booth' && {
              number: (el as BoothElement).number || `B${Math.floor(Math.random() * 1000)}`,
              status: (el as BoothElement).status || 'available',
              dimensions: (el as BoothElement).dimensions || {
                imperial: '10x10 ft',
                metric: '3x3 m'
              }
            })
          })),
          canvasSize: useCanvasStore.getState().canvasSize,
          zoom: 1,
          offset: { x: 0, y: 0 },
          grid: {
            enabled: true,
            size: 20,
            snap: true,
            opacity: 0.3
          },
          backgroundImage: useCanvasStore.getState().backgroundImage
        }
      };

      const result = (id === 'new' || !id) 
        ? await floorPlanAPI.createFloorPlan(floorPlanData)
        : await floorPlanAPI.updateFloorPlan(id, floorPlanData);
      
      if (result.success) {
        setSaveStatus('✅ Saved successfully!');
        setShowSaveDialog(false);
        
        if ((id === 'new' || !id) && result.data.floorplan?.id) {
          navigate(`/admin/floor-plans/${result.data.floorplan.id}/edit`, { replace: true });
        }
        
        setTimeout(() => setSaveStatus(''), 3000);
      } else {
        setSaveStatus('❌ Save failed');
        setTimeout(() => setSaveStatus(''), 3000);
      }
    } catch (error) {
      console.error('Save error:', error);
      setSaveStatus('❌ Save failed - Check connection');
      setTimeout(() => setSaveStatus(''), 3000);
    } finally {
      setIsSaving(false);
    }
  };

  const handlePublish = async () => {
    setIsPublished(true);
    await handleSave();
  };

  const handleHallFloorplanUpload = async () => {
    if (!selectedHall) {
      alert('Please select a hall first.');
      return;
    }

    const currentHall = halls.find(h => h.id === selectedHall.id);

    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
      if (input.files && input.files[0]) {
        try {
          const formData = new FormData();
          formData.append('file', input.files[0]);
          const uploadResponse = await fetch('http://localhost:5000/upload', {
            method: 'POST',
            body: formData,
          });
          const uploadData = await uploadResponse.json();
          const filename = uploadData.filename;
          const url = `http://localhost:5000/uploads/${filename}`;

          // Auto-detect booths using OpenCV
          const detectResponse = await fetch('http://localhost:5000/detect-from-upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename, backend: 'opencv' }),
          });
          const detectData = await detectResponse.json();

          // Also detect hall polygons for this floor plan
          const hallDetectResponse = await fetch('http://localhost:5000/detect-halls-from-upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename }),
          });
          const hallDetectData = await hallDetectResponse.json();

          const detectedElements = detectData.rects ? detectData.rects.map((rect: any, index: number) => {
            const scale = 1; // Use original size first
            return {
            type: 'booth',
            x: rect[0] * scale,
            y: rect[1] * scale, 
            width: (rect[2] - rect[0]) * scale,
            height: (rect[3] - rect[1]) * scale,
            rotation: 0,
            fill: '#10b981',
            stroke: '#333333',
            strokeWidth: 2,
            draggable: true,
            layer: 1,
            customProperties: {},
            number: `${selectedHall.id.toUpperCase()}-${String(index + 1).padStart(3, '0')}`,
            status: 'available',
            dimensions: {
              imperial: `${Math.round((rect[2] - rect[0])/30)}' x ${Math.round((rect[3] - rect[1])/30)}'`,
              metric: `${((rect[2] - rect[0])/100).toFixed(1)}m x ${((rect[3] - rect[1])/100).toFixed(1)}m`
            }
            };
          }) : [];

          // Add detected hall polygons as canvas elements
          const hallPolygons: any[] = [];
          if (hallDetectData.halls && hallDetectData.halls.length > 0) {
            hallDetectData.halls.forEach((hall: any) => {
              const polygon = hall.polygon;
              if (polygon && polygon.length > 0) {
                const scaledPoints: number[] = [];
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                
                polygon.forEach(([x, y]: [number, number]) => {
                  scaledPoints.push(x, y);
                  minX = Math.min(minX, x);
                  minY = Math.min(minY, y);
                  maxX = Math.max(maxX, x);
                  maxY = Math.max(maxY, y);
                });
                
                const relativePoints: number[] = [];
                for (let i = 0; i < scaledPoints.length; i += 2) {
                  relativePoints.push(scaledPoints[i] - minX, scaledPoints[i + 1] - minY);
                }
                
                const hallElement = {
                  type: 'shape',
                  shapeType: 'polygon',
                  x: minX,
                  y: minY,
                  width: maxX - minX,
                  height: maxY - minY,
                  rotation: 0,
                  fill: 'rgba(255, 165, 0, 0.4)',
                  stroke: '#FF6B35',
                  strokeWidth: 3,
                  draggable: true,
                  layer: 0,
                  points: relativePoints,
                  customProperties: {
                    isDetectedHall: true,
                    hallId: hall.id,
                    hallName: hall.name
                  }
                };
                
                hallPolygons.push(hallElement);
              }
            });
          }

          const hallData = { url, elements: [...hallPolygons, ...detectedElements] };
          
          setBackgroundImage({
            url,
            opacity: 0.7,
            fitMode: 'fit',
            locked: false,
            position: { x: 0, y: 0 },
            scale: 1,
            rotation: 0,
          });
          
          resetCanvas();
          [...hallPolygons, ...detectedElements].forEach(element => {
            addElement(element);
          });

          alert(`Floor plan uploaded: ${detectedElements.length} booths and ${hallPolygons.length} halls detected for ${selectedHall.name}`);
          
          const shouldSave = confirm(`Save floor plan for ${selectedHall.name}?`);
          if (shouldSave) {
            await handleSaveHallFloorPlan(selectedHall.id, hallData);
          }
        } catch (err) {
          console.error('Upload error:', err);
          alert('Upload or detection failed. Check console.');
        }
      }
    };
    input.click();
  };



  const handleBiecFloorplanUpload = async () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
      if (input.files && input.files[0]) {
        try {
          // Upload file
          const formData = new FormData();
          formData.append('file', input.files[0]);
          const uploadResponse = await fetch('http://localhost:5000/upload', {
            method: 'POST',
            body: formData,
          });
          const uploadData = await uploadResponse.json();
          const filename = uploadData.filename;

          // Detect halls
          const detectResponse = await fetch('http://localhost:5000/detect-halls-from-upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename }),
          });
          const detectData = await detectResponse.json();

          if (detectData.halls && detectData.halls.length > 0) {
            // Store image dimensions for reverse transformation
            const imageWidth = detectData.imageWidth;
            const imageHeight = detectData.imageHeight;
            setDetectedImageDimensions({ width: imageWidth, height: imageHeight });
            
            // Convert pixel polygons to lat/lng for map display
            const convertedHalls = detectData.halls.map((hall: any) => {
              const latLngPolygon = hall.polygon.map(([x, y]: [number, number]) => {
                // Convert pixel coordinates to lat/lng using image bounds
                const imageBounds = [[13.0608, 77.4738], [13.0643, 77.4780]]; // SW to NE
                const [swLat, swLng] = imageBounds[0];
                const [neLat, neLng] = imageBounds[1];
                const lat = neLat - ((y / imageHeight) * (neLat - swLat));
                const lng = swLng + ((x / imageWidth) * (neLng - swLng));
                return [lat, lng];
              });
              return {
                id: hall.id,
                name: hall.name,
                polygon: latLngPolygon,
                color: hall.color || '#10b981', // Use booth-like color
              };
            });

            // Replace existing halls with detected ones from BIEC and save to database
            console.log('Setting detected halls:', convertedHalls);
            setHalls(convertedHalls);
            setDetectedHallsForSelection(convertedHalls);
            console.log('Halls state updated, count:', convertedHalls.length);
            
            // Save detected halls to database
            convertedHalls.forEach(async (hall) => {
              try {
                await hallAPI.createHall({
                  name: hall.name,
                  polygon: hall.polygon,
                  color: hall.color
                });
              } catch (err) {
                console.log('Hall might already exist:', hall.name);
              }
            });
            
            // Set background image first
            const url = `http://localhost:5000/uploads/${filename}`;
            useCanvasStore.getState().setBackgroundImage({
              url,
              opacity: 1,
              fitMode: 'center',
              locked: false,
              position: { x: 0, y: 0 },
              scale: 1,
              rotation: 0,
            });
            
            // Wait a bit for background to load, then add hall polygons
            setTimeout(() => {
              resetCanvas();
              const hallPolygons: any[] = [];
              detectData.halls.forEach((hall: any) => {
                const polygon = hall.polygon;
                if (polygon && polygon.length > 0) {
                  const scaledPoints: number[] = [];
                  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                  
                  polygon.forEach(([x, y]: [number, number]) => {
                    scaledPoints.push(x, y);
                    minX = Math.min(minX, x);
                    minY = Math.min(minY, y);
                    maxX = Math.max(maxX, x);
                    maxY = Math.max(maxY, y);
                  });
                  
                  const relativePoints: number[] = [];
                  for (let i = 0; i < scaledPoints.length; i += 2) {
                    relativePoints.push(scaledPoints[i] - minX, scaledPoints[i + 1] - minY);
                  }
                  
                  const hallElement = {
                    type: 'shape',
                    shapeType: 'polygon',
                    x: minX,
                    y: minY,
                    width: maxX - minX,
                    height: maxY - minY,
                    rotation: 0,
                    fill: `rgba(${parseInt((hall.color || '#10b981').slice(1,3),16)},${parseInt((hall.color || '#10b981').slice(3,5),16)},${parseInt((hall.color || '#10b981').slice(5,7),16)},0.6)`,
                    stroke: hall.color || '#10b981',
                    strokeWidth: 2,
                    draggable: true,
                    layer: 0,
                    points: relativePoints,
                    customProperties: {
                      isDetectedHall: true,
                      hallId: hall.id,
                      hallName: hall.name
                    }
                  } as Omit<ShapeElement, 'id' | 'selected'>;
                  
                  hallPolygons.push(hallElement);
                  addElement(hallElement);
                }
              });
              console.log('Added hall polygons to canvas:', hallPolygons.length);
            }, 500);
          } else {
            alert('No halls detected. Make sure the floorplan has distinct colored regions.');

          }



        } catch (err) {
          console.error(err);
          alert('Upload failed. Check console.');
        }
      }
    };
    input.click();
  };

  return (
    <div className="floor-plan-builder fixed inset-0 flex flex-col bg-gray-50 overflow-hidden">
      {/* Header */}
      <div className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 shadow-sm z-10">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate('/dashboard')}
            className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <FontAwesomeIcon icon="fas fa-arrow-left" size={16} />
          </button>
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-blue-600 rounded flex items-center justify-center">
              <FontAwesomeIcon icon="fas fa-drafting-compass" size={16} className="text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-gray-900">Floor Plan Builder</h1>
              <p className="text-sm text-gray-500">
                {selectedAreaMap ? selectedAreaMap.name : 'Select an area map to begin'}
              </p>
            </div>
          </div>
          {saveStatus && (
            <span className="text-xs px-3 py-1 rounded-full bg-green-100 text-green-700">
              {saveStatus}
            </span>
          )}
        </div>

        <div className="flex items-center space-x-3">
          <button
            onClick={handleBiecFloorplanUpload}
            className="px-3 py-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg transition-colors"
            title="Upload Primary BIEC Floorplan"
          >
            <FontAwesomeIcon icon="fas fa-upload" size={14} className="mr-2" />
            Upload Primary Floorplan
          </button>

          {selectedAreaMap && (
            <button
              onClick={() => setShowAreaMapSelector(true)}
              className="px-3 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <FontAwesomeIcon icon="fas fa-map" size={14} className="mr-2" />
              Change Map
            </button>
          )}

          <button
            onClick={() => setShowPreview(true)}
            className="px-4 py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg font-medium transition-colors"
          >
            Preview
          </button>
          <button
            onClick={() => setShowSaveDialog(true)}
            disabled={isSaving}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? 'Saving...' : 'Save'}
          </button>
          <button
            onClick={handlePublish}
            disabled={isSaving}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Publish
          </button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="h-12 bg-white border-b border-gray-200 flex items-center justify-between px-6">
        <div className="flex items-center space-x-4">

          
          {/* Design Tools */}
          <div className="flex items-center space-x-1">
            {[
              { id: 'select', icon: 'fas fa-mouse-pointer', label: 'Select' },
              { id: 'booth', icon: 'fas fa-square', label: 'Booth' },
              { id: 'wall', icon: 'fas fa-minus', label: 'Wall' },
              { id: 'text', icon: 'fas fa-font', label: 'Text' },
              { id: 'door', icon: 'fas fa-door-open', label: 'Door' },
              { id: 'furniture', icon: 'fas fa-couch', label: 'Furniture' },
            ].map((tool) => (
              <button
                key={tool.id}
                onClick={() => useCanvasStore.getState().setActiveTool(tool.id)}
                className={`p-2 rounded hover:bg-gray-100 transition-colors ${activeTool === tool.id ? 'bg-blue-100 text-blue-600' : 'text-gray-600'}`}
                title={tool.label}
              >
                <FontAwesomeIcon icon={tool.icon} size={16} />
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <button
            onClick={() => setIsEditingMode(!isEditingMode)}
            className={`px-3 py-2 ${isEditingMode ? 'bg-green-600 hover:bg-green-700' : 'bg-gray-600 hover:bg-gray-700'} text-white text-sm rounded-md transition-colors`}
            title="Toggle booth/hall editing mode"
          >
            <FontAwesomeIcon icon="fas fa-edit" size={14} className="mr-2" />
            {isEditingMode ? 'Exit Edit' : 'Edit Mode'}
          </button>
          {!selectedHall && halls.length > 0 && !isEditingMode && (
            <select
              value={''}
              onChange={(e) => {
                if (e.target.value) {
                  const hall = halls.find(h => h.id === e.target.value);
                  if (hall) {
                    handleHallSelect(hall.id, hall.name);
                    // Load existing floorplan if available
                    const hallFloor = biecFloorplan?.floors?.find((f: any) => f.id === e.target.value);
                    if (hallFloor) {
                      resetCanvas();
                      if (hallFloor.floorplan.elements) {
                        hallFloor.floorplan.elements.forEach((el: any) => addElement(el));
                      }
                    }
                  }
                }
              }}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-[200px]"
            >
              <option value="">Select Hall to Upload ({halls.length} halls)</option>
              {halls.map(hall => (
                <option key={hall.id} value={hall.id}>
                  {hall.name} {biecFloorplan?.floors?.find((f: any) => f.id === hall.id) ? '✓' : ''}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center space-x-2">
            <button
              className={`p-2 rounded transition-colors ${
                grid.enabled ? 'bg-blue-100 text-blue-600' : 'text-gray-600 hover:bg-gray-100'
              }`}
              onClick={() => useCanvasStore.getState().toggleGrid()}
              title="Toggle Grid"
            >
              <FontAwesomeIcon icon="fas fa-th" size={16} />
            </button>
            <span className="text-sm text-gray-600">
              Zoom: {Math.round(zoom * 100)}%
            </span>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar - Tools */}
        <div className="w-64 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Design Tools</h3>
            <ToolsPanel />
          </div>
          

          
          <div className="p-4 border-b border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900 mb-3">Statistics</h3>
            <div className="space-y-2 text-sm text-gray-600">
              <div className="flex justify-between">
                <span>Elements:</span>
                <span>{elements.length}</span>
              </div>
              <div className="flex justify-between">
                <span>Booths:</span>
                <span>{elements.filter(el => el.type === 'booth').length}</span>
              </div>
              <div className="flex justify-between">
                <span>Active Tool:</span>
                <span className="capitalize">{activeTool}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center - Canvas/Map */}
        <div className="flex-1 relative bg-gray-100">
          {selectedHall ? (
            showHallPreview ? (
              <div className="absolute inset-0 flex flex-col">
                <div className="p-4 bg-white border-b flex items-center justify-between">
                  <h2 className="text-lg font-semibold">{selectedHall.name} - Preview</h2>
                  <button
                    onClick={() => setShowHallPreview(false)}
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition-colors"
                  >
                    Back to Upload
                  </button>
                </div>
                <div className="flex-1 bg-gray-100">
                  <Canvas />
                </div>
              </div>
            ) : showImagePreview ? (
              <div className="absolute inset-0 flex flex-col">
                <div className="p-4 bg-white border-b flex items-center justify-between">
                  <h2 className="text-lg font-semibold">{selectedHall.name} - Floorplan Preview</h2>
                  <button
                    onClick={() => {
                      setShowImagePreview(false);
                      resetCanvas();
                    }}
                    className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition-colors"
                  >
                    Back to Upload
                  </button>
                </div>
                <div className="flex-1 bg-gray-100">
                  <Canvas />
                </div>
              </div>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-gray-50">
                <div className="bg-white rounded-lg shadow-xl p-8 max-w-md w-full">
                  <h2 className="text-xl font-bold text-gray-900 mb-4">Upload Floorplan for {selectedHall.name}</h2>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Select Floorplan Image
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        disabled={isSaving}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                      />
                      {uploadFile && (
                        <p className="mt-2 text-sm text-green-600">✓ {uploadFile.name}</p>
                      )}
                    </div>

                    {uploadFile && (
                      <button
                        onClick={handlePreviewFloorplan}
                        disabled={isSaving}
                        className="w-full px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-md font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSaving ? 'Processing...' : 'Preview Floorplan on Canvas 2D'}
                      </button>
                    )}

                    {saveStatus && (
                      <div className="p-3 bg-blue-50 text-blue-700 rounded-md text-sm">
                        {saveStatus}
                      </div>
                    )}

                    <div className="flex flex-col space-y-2">
                      <button
                        onClick={handleSaveFloorplan}
                        disabled={!uploadFile || isSaving}
                        className="w-full px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isSaving ? 'Uploading...' : 'Save Floorplan'}
                      </button>
                      
                      {biecFloorplan?.floors?.find((f: any) => f.id === selectedHall.id) && (
                        <button
                          onClick={() => {
                            const hallFloor = biecFloorplan.floors.find((f: any) => f.id === selectedHall.id);
                            if (hallFloor) {
                              resetCanvas();
                              if (hallFloor.floorplan.elements) {
                                hallFloor.floorplan.elements.forEach((el: any) => addElement(el));
                              }
                              setShowHallPreview(true);
                            }
                          }}
                          className="w-full px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md font-medium transition-colors"
                        >
                          Preview Floorplan
                        </button>
                      )}
                      
                      <button
                        onClick={() => {
                          setSelectedHall(null);
                          setUploadFile(null);
                          setShowHallPreview(false);
                          setShowImagePreview(false);
                          // Restore hall polygons on canvas
                          resetCanvas();
                          const hallPolygons = elements.filter(el => 
                            el.type === 'shape' && el.customProperties?.isDetectedHall
                          );
                          hallPolygons.forEach(el => addElement(el));
                        }}
                        disabled={isSaving}
                        className="w-full px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md font-medium transition-colors disabled:opacity-50"
                      >
                        Back to BIEC
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )
          ) : (
            <BIECFloorPlan onHallSelect={handleHallSelect} />
          )}
          

        </div>

        {/* Right Sidebar - Properties */}
        <div className="w-64 bg-white border-l border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <h3 className="text-sm font-semibold text-gray-900">
              {isEditingMode ? 'Edit Mode' : 'Properties'}
            </h3>
          </div>
          <div className="p-4 flex-1 overflow-y-auto">
            {selectedHall && !isEditingMode ? (
              <div className="space-y-4">
                <div className="p-3 bg-blue-50 rounded-lg">
                  <h4 className="text-sm font-medium text-blue-900 mb-2">Hall: {selectedHall.name}</h4>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleUploadFloorplan(e.target.files[0]);
                      }
                    }}
                    disabled={isSaving}
                    className="w-full mb-2 px-3 py-2 border border-gray-300 rounded-md text-sm"
                  />
                  <button
                    onClick={() => {
                      const hallFloor = biecFloorplan?.floors?.find((f: any) => f.id === selectedHall.id);
                      if (hallFloor) {
                        // Load existing hall floorplan
                        resetCanvas();
                        if (hallFloor.floorplan.backgroundImage) {
                          setBackgroundImage({
                            url: hallFloor.floorplan.backgroundImage,
                            opacity: 0.7,
                            fitMode: 'fit',
                            locked: false,
                            position: { x: 0, y: 0 },
                            scale: 1,
                            rotation: 0,
                          });
                        }
                        hallFloor.floorplan.elements?.forEach((el: any) => addElement(el));
                      }
                    }}
                    disabled={!biecFloorplan?.floors?.find((f: any) => f.id === selectedHall.id)}
                    className="w-full px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Load Existing
                  </button>
                </div>
              </div>
            ) : isEditingMode ? (
              <div className="space-y-4">
                {/* Selection Info */}
                <div className="p-3 bg-gray-50 rounded-lg">
                  <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide mb-2">Selected</h4>
                  {selectedBoothId ? (
                    <div className="text-sm">
                      <div className="font-medium text-blue-600">Booth</div>
                      <div className="text-gray-600">ID: {selectedBoothId.slice(0, 8)}...</div>
                    </div>
                  ) : selectedEditingHallId ? (
                    <div className="text-sm">
                      <div className="font-medium text-green-600">Hall</div>
                      <div className="text-gray-600">ID: {selectedEditingHallId.slice(0, 8)}...</div>
                    </div>
                  ) : (
                    <div className="text-sm text-gray-500">Click a booth or hall to select</div>
                  )}
                </div>

                {/* Upload Images */}
                <div className="space-y-3">
                  <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Upload Images</h4>
                  <div className="grid grid-cols-4 gap-2">
                    {[1, 2, 3, 4].map(index => (
                      <button
                        key={index}
                        onClick={() => {
                          const input = document.createElement('input');
                          input.type = 'file';
                          input.accept = 'image/*';
                          input.onchange = (e) => {
                            const file = (e.target as HTMLInputElement).files?.[0];
                            if (file) {
                              const reader = new FileReader();
                              reader.onload = (event) => {
                                const imageUrl = event.target?.result as string;
                                setBackgroundImage({
                                  url: imageUrl,
                                  opacity: 1,
                                  fitMode: 'fit',
                                  locked: false,
                                  position: { x: 0, y: 0 },
                                  scale: 1,
                                  rotation: 0
                                });
                              };
                              reader.readAsDataURL(file);
                            }
                          };
                          input.click();
                        }}
                        className="w-8 h-8 rounded border-2 border-gray-300 hover:border-gray-500 cursor-pointer flex items-center justify-center bg-gray-100 transition-colors hover:bg-gray-200"
                        title="Click to upload image"
                      >
                        <FontAwesomeIcon icon="fas fa-upload" size={10} className="text-gray-600" />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Size Controls - Only for booths */}
                {selectedBoothId && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Size</h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Width</label>
                        <input
                          type="number"
                          value={boothSize.width}
                          onChange={(e) => updateBoothSize(parseInt(e.target.value) || 120, boothSize.height)}
                          className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                          min="50"
                          max="500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-600 mb-1">Height</label>
                        <input
                          type="number"
                          value={boothSize.height}
                          onChange={(e) => updateBoothSize(boothSize.width, parseInt(e.target.value) || 80)}
                          className="w-full px-2 py-1 text-sm border border-gray-300 rounded"
                          min="30"
                          max="400"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => updateBoothSize(boothSize.width * 0.9, boothSize.height * 0.9)}
                        className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded"
                      >
                        <FontAwesomeIcon icon="fas fa-minus" size={10} className="mr-1" />
                        Smaller
                      </button>
                      <button
                        onClick={() => updateBoothSize(boothSize.width * 1.1, boothSize.height * 1.1)}
                        className="px-2 py-1 text-xs bg-gray-100 hover:bg-gray-200 rounded"
                      >
                        <FontAwesomeIcon icon="fas fa-plus" size={10} className="mr-1" />
                        Larger
                      </button>
                    </div>
                  </div>
                )}

                {/* Background Image Transparency */}
                <div className="space-y-3">
                  <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Background Image</h4>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Transparency</label>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.1"
                      value={useCanvasStore.getState().backgroundImage?.opacity || 1}
                      onChange={(e) => {
                        const bg = useCanvasStore.getState().backgroundImage;
                        if (bg) {
                          useCanvasStore.getState().setBackgroundImage({
                            ...bg,
                            opacity: parseFloat(e.target.value)
                          });
                        }
                      }}
                      className="w-full"
                    />
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                      <span>Transparent</span>
                      <span>Opaque</span>
                    </div>
                  </div>
                </div>

                {/* Add New Booth */}
                <div className="space-y-3">
                  <h4 className="text-xs font-medium text-gray-700 uppercase tracking-wide">Add Booth</h4>
                  <p className="text-xs text-gray-600">Click and drag on the canvas to add a new booth</p>
                  <div className="text-xs text-gray-500">
                    Size: {boothSize.width}×{boothSize.height}px
                    <br />
                    Color: <span style={{ color: boothColor }}>{boothColor}</span>
                  </div>
                </div>
              </div>
            ) : (
              <PropertiesPanel />
            )}

          </div>
        </div>
      </div>

      {/* Area Map Selector Modal */}
      {showAreaMapSelector && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[80vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-900">Select Area Map</h2>
                <button
                  onClick={() => setShowAreaMapSelector(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <FontAwesomeIcon icon="fas fa-times" size={20} />
                </button>
              </div>
            </div>
            <div className="p-6">
              <AreaMapSelector
                onMapSelected={handleAreaMapSelected}
                selectedMapId={selectedAreaMap?.id}
                onHallsDetected={handleHallsDetected}
              />
            </div>
          </div>
        </div>
      )}

      {/* Save Dialog */}
      {showSaveDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Save Floor Plan</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Floor Plan Name
                  </label>
                  <input
                    type="text"
                    value={floorPlanName}
                    onChange={(e) => setFloorPlanName(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter floor plan name"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Assign to Hall
                  </label>
                  <select
                    value={selectedHall?.id || ''}
                    onChange={(e) => {
                      const hall = halls.find(h => h.id === e.target.value);
                      if (hall) handleHallSelect(hall.id, hall.name);
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select a hall</option>
                    {halls.map(hall => (
                      <option key={hall.id} value={hall.id}>{hall.name}</option>
                    ))}
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Description (Optional)
                  </label>
                  <textarea
                    value={floorPlanDescription}
                    onChange={(e) => setFloorPlanDescription(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    rows={3}
                    placeholder="Enter description"
                  />
                </div>
                
                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="publish"
                    checked={isPublished}
                    onChange={(e) => setIsPublished(e.target.checked)}
                    className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                  />
                  <label htmlFor="publish" className="ml-2 block text-sm text-gray-900">
                    Publish immediately (make visible to users)
                  </label>
                </div>
              </div>
              
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowSaveDialog(false)}
                  className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSave}
                  disabled={!floorPlanName.trim() || isSaving}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSaving ? 'Saving...' : 'Save Floor Plan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {showPreview && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-6xl h-5/6">
            <div className="p-4 border-b flex items-center justify-between">
              <h2 className="text-xl font-semibold">Floor Plan Preview</h2>
              <div className="flex items-center space-x-4">
                <button
                  onClick={() => setPreviewMode('2d')}
                  className={`px-3 py-1 rounded ${previewMode === '2d' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}
                >
                  2D View
                </button>
                <button
                  onClick={() => setPreviewMode('3d')}
                  className={`px-3 py-1 rounded ${previewMode === '3d' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}
                >
                  3D View
                </button>
                <button onClick={() => setShowPreview(false)} className="text-gray-500 hover:text-gray-700">
                  <FontAwesomeIcon icon="fas fa-times" size={20} />
                </button>
              </div>
            </div>
            <div className="flex-1 h-full">
              {previewMode === '2d' ? (
                <div className="h-full p-4">
                  <Canvas />
                </div>
              ) : (
                // Use the real 3D viewer for consistency with user view
                <div className="h-full p-4">
                  <div className="h-full min-h-[400px]">
                    <FloorPlanViewer3D />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};