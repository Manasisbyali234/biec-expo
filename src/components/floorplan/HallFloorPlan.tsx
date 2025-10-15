import React, { useState } from 'react';
import { Canvas } from '../canvas/Canvas';
import { FontAwesomeIcon } from '../icons/FontAwesomeIcon';

interface Hall {
  id: string;
  name: string;
  floorPlanData?: {
    url?: string;
    elements: any[];
  };
}

interface HallFloorPlanProps {
  hall: Hall;
  onBack: () => void;
  onSave?: (hallId: string, data: any) => Promise<void>;
  isAdmin?: boolean;
}

export const HallFloorPlan: React.FC<HallFloorPlanProps> = ({ 
  hall, 
  onBack, 
  onSave,
  isAdmin = false 
}) => {
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const handleSave = async () => {
    if (!onSave) return;
    
    setSaving(true);
    try {
      await onSave(hall.id, hall.floorPlanData);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (error) {
      console.error('Save failed:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleBackClick = () => {
    if (isAdmin && saveSuccess) {
      const confirmed = window.confirm(`Floorplan for ${hall.name} saved successfully. Return to BIEC view?`);
      if (confirmed) onBack();
    } else {
      onBack();
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6 shadow-sm">
        <div className="flex items-center space-x-3">
          <button
            onClick={handleBackClick}
            className="p-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
            title="Back to BIEC"
          >
            <FontAwesomeIcon icon="fas fa-arrow-left" size={16} />
          </button>
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{hall.name}</h2>
            <p className="text-xs text-gray-500">Hall Floor Plan</p>
          </div>
        </div>

        {isAdmin && onSave && (
          <div className="flex items-center space-x-3">
            {saveSuccess && (
              <span className="text-sm text-green-600 font-medium">
                ✓ Saved successfully
              </span>
            )}
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Floor Plan'}
            </button>
          </div>
        )}
      </div>

      {/* Canvas */}
      <div className="flex-1 relative bg-gray-100">
        <Canvas />
      </div>
    </div>
  );
};
