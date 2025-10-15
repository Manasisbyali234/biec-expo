import React from 'react';
import { Canvas } from '../canvas/Canvas';
import { useCanvasStore } from '../../store/canvasStore';

interface BIECFloorPlanProps {
  onHallSelect: (hallId: string, hallName: string) => void;
}

export const BIECFloorPlan: React.FC<BIECFloorPlanProps> = ({ onHallSelect }) => {
  const { elements } = useCanvasStore();

  React.useEffect(() => {
    const handleHallClick = (event: CustomEvent) => {
      const { hallId, hallName } = event.detail;
      if (hallId && hallName) {
        onHallSelect(hallId, hallName);
      }
    };

    window.addEventListener('hall-polygon-click', handleHallClick as EventListener);
    return () => {
      window.removeEventListener('hall-polygon-click', handleHallClick as EventListener);
    };
  }, [onHallSelect]);

  return (
    <div className="h-full relative">
      <Canvas />
      <div className="absolute top-4 left-4 bg-white/90 px-4 py-2 rounded-lg shadow-md">
        <p className="text-sm font-medium text-gray-700">
          Click on a hall polygon or use the hall buttons above to upload/view floorplans
        </p>
        <p className="text-xs text-gray-500 mt-1">
          {elements.filter(el => el.customProperties?.isDetectedHall).length} hall polygons detected
        </p>
      </div>
    </div>
  );
};
