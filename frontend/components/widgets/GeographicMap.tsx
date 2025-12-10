import React from 'react';

interface GeographicMapProps {
  // In the future, this component will accept data and configuration for the map.
  // For now, it's a placeholder.
}

export const GeographicMap = (props: GeographicMapProps) => {
  return (
    <div className="bg-white p-6 rounded-lg shadow h-96 flex items-center justify-center">
      <p className="text-gray-600 text-lg">Geographic Map Widget (Coming Soon)</p>
    </div>
  );
};
