import React, { useEffect, useRef } from 'react';
import {
  Chart,
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  BarController,
  LineController,
  DoughnutController,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { useTheme } from '../context/ThemeContext';

Chart.register(
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  BarController,
  LineController,
  DoughnutController,
  Tooltip,
  Legend,
  Filler
);

export default function ChartCanvas({ type, data, options = {}, height = 240 }) {
  const canvasRef = useRef(null);
  const chartRef = useRef(null);
  const { isDark } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const tickColor = isDark ? '#a1a1aa' : '#71717a';
    const gridColor = isDark ? 'rgba(63,63,70,0.45)' : 'rgba(228,228,231,0.7)';

    const mergedOptions = {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 350 },
      plugins: {
        legend: {
          labels: {
            color: tickColor,
            usePointStyle: true,
            boxWidth: 8,
            font: { family: 'Inter, sans-serif', size: 11 },
          },
          ...(options.plugins?.legend || {}),
        },
        tooltip: {
          backgroundColor: isDark ? '#18181b' : '#09090b',
          titleColor: '#ffffff',
          bodyColor: '#e4e4e7',
          padding: 10,
          cornerRadius: 10,
          ...(options.plugins?.tooltip || {}),
        },
        ...(options.plugins || {}),
      },
      scales:
        type === 'doughnut' || type === 'pie'
          ? undefined
          : {
              x: {
                grid: { display: false },
                ticks: { color: tickColor, font: { size: 11 } },
                ...(options.scales?.x || {}),
              },
              y: {
                grid: { color: gridColor, drawBorder: false },
                ticks: { color: tickColor, font: { size: 11 } },
                ...(options.scales?.y || {}),
              },
              ...(options.scales || {}),
            },
      ...options,
    };

    // Preserve explicit plugin overrides cleanly
    if (options.plugins) {
      mergedOptions.plugins = { ...mergedOptions.plugins, ...options.plugins };
    }

    chartRef.current = new Chart(canvas, {
      type,
      data,
      options: mergedOptions,
    });

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, data, options, isDark]);

  return (
    <div style={{ height }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
