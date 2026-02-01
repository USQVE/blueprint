import { useState, useCallback, useRef, useEffect } from 'react';

// Types
interface Pin {
  name: string;
  color: string;
  type: 'input' | 'output';
}

interface Node {
  id: string;
  name: string;
  x: number;
  y: number;
  inputs: Pin[];
  outputs: Pin[];
  nodeType: 'event' | 'function' | 'variable';
}

interface Connection {
  fromNode: string;
  fromPin: string;
  toNode: string;
  toPin: string;
  color: string;
}

// Color mapping
const colorMap: Record<string, string> = {
  'белый': '#ffffff',
  'white': '#ffffff',
  'зеленый': '#22c55e',
  'green': '#22c55e',
  'желтый': '#eab308',
  'yellow': '#eab308',
  'красный': '#ef4444',
  'red': '#ef4444',
  'синий': '#3b82f6',
  'blue': '#3b82f6',
};

const defaultInput = `[Key One] (Pressed - Белый) → [FindThrowSpots] (execute - Белый)
[FindThrowSpots] (then - Белый) → [ForLoop X] (execute - Белый)
[ForLoop X] (LoopBody - Белый) → [ForLoop Y] (execute - Белый)
[ForLoop X] (Index - Зеленый) → [Multiply X] (A - Зеленый)
[ForLoop Y] (Index - Зеленый) → [Multiply Y] (A - Зеленый)
[Multiply X] (ReturnValue - Зеленый) → [MakeVector] (X - Зеленый)
[Multiply Y] (ReturnValue - Зеленый) → [MakeVector] (Y - Зеленый)
[GetActorLocation] (ReturnValue - Желтый) → [Add Base] (A - Желтый)
[MakeVector] (ReturnValue - Желтый) → [Add Base] (B - Желтый)
[Add Base] (ReturnValue - Желтый) → [Add Height] (A - Желтый)
[ForLoop Y] (LoopBody - Белый) → [LineTraceSingle] (execute - Белый)
[Add Height] (ReturnValue - Желтый) → [LineTraceSingle] (Start - Желтый)
[TargetLocation] (Value - Желтый) → [LineTraceSingle] (End - Желтый)
[LineTraceSingle] (then - Белый) → [Branch Visibility] (execute - Белый)
[LineTraceSingle] (ReturnValue - Красный) → [Branch Visibility] (Condition - Красный)
[Branch Visibility] (true - Белый) → [SuggestProjectileVelocity] (execute - Белый)
[Add Height] (ReturnValue - Желтый) → [SuggestProjectileVelocity] (StartLocation - Желтый)
[TargetLocation] (Value - Желтый) → [SuggestProjectileVelocity] (EndLocation - Желтый)
[ThrowSpeed] (Value - Зеленый) → [SuggestProjectileVelocity] (LaunchSpeed - Зеленый)
[SuggestProjectileVelocity] (then - Белый) → [Branch Ballistics] (execute - Белый)
[SuggestProjectileVelocity] (ReturnValue - Красный) → [Branch Ballistics] (Condition - Красный)
[Branch Ballistics] (true - Белый) → [DrawDebugSphere] (execute - Белый)
[Add Base] (ReturnValue - Желтый) → [DrawDebugSphere] (Center - Желтый)`;

function parseInput(input: string): { nodes: Node[]; connections: Connection[] } {
  const lines = input.trim().split('\n').filter(line => line.trim());
  const nodesMap = new Map<string, Node>();
  const connections: Connection[] = [];

  // Parse each line
  lines.forEach(line => {
    const match = line.match(/\[(.+?)\]\s*\((.+?)\s*-\s*(.+?)\)\s*→\s*\[(.+?)\]\s*\((.+?)\s*-\s*(.+?)\)/);
    if (match) {
      const [, fromNode, fromPin, fromColor, toNode, toPin, toColor] = match;
      const color = colorMap[fromColor.toLowerCase().trim()] || '#ffffff';

      // Create or update source node
      if (!nodesMap.has(fromNode)) {
        nodesMap.set(fromNode, {
          id: fromNode,
          name: fromNode,
          x: 0,
          y: 0,
          inputs: [],
          outputs: [],
          nodeType: fromNode.includes('Key') ? 'event' : fromNode.includes('Location') || fromNode.includes('Speed') ? 'variable' : 'function',
        });
      }
      const sourceNode = nodesMap.get(fromNode)!;
      if (!sourceNode.outputs.find(p => p.name === fromPin)) {
        sourceNode.outputs.push({ name: fromPin, color, type: 'output' });
      }

      // Create or update target node
      if (!nodesMap.has(toNode)) {
        nodesMap.set(toNode, {
          id: toNode,
          name: toNode,
          x: 0,
          y: 0,
          inputs: [],
          outputs: [],
          nodeType: toNode.includes('Branch') ? 'function' : 'function',
        });
      }
      const targetNode = nodesMap.get(toNode)!;
      const targetColor = colorMap[toColor.toLowerCase().trim()] || '#ffffff';
      if (!targetNode.inputs.find(p => p.name === toPin)) {
        targetNode.inputs.push({ name: toPin, color: targetColor, type: 'input' });
      }

      connections.push({
        fromNode,
        fromPin,
        toNode,
        toPin,
        color,
      });
    }
  });

  // Auto-layout nodes
  const nodes = Array.from(nodesMap.values());
  const columns: string[][] = [];
  const nodeColumn = new Map<string, number>();
  const placed = new Set<string>();

  // Find root nodes (nodes with no inputs connected)
  const hasIncomingConnection = new Set(connections.map(c => c.toNode));
  const rootNodes = nodes.filter(n => !hasIncomingConnection.has(n.id));

  // BFS to assign columns
  const queue = rootNodes.map(n => ({ id: n.id, col: 0 }));
  while (queue.length > 0) {
    const { id, col } = queue.shift()!;
    if (placed.has(id)) continue;
    placed.add(id);

    if (!columns[col]) columns[col] = [];
    columns[col].push(id);
    nodeColumn.set(id, col);

    const outgoing = connections.filter(c => c.fromNode === id);
    outgoing.forEach(c => {
      if (!placed.has(c.toNode)) {
        queue.push({ id: c.toNode, col: col + 1 });
      }
    });
  }

  // Assign positions
  columns.forEach((col, colIndex) => {
    col.forEach((nodeId, rowIndex) => {
      const node = nodesMap.get(nodeId);
      if (node) {
        node.x = 100 + colIndex * 280;
        node.y = 100 + rowIndex * 180;
      }
    });
  });

  return { nodes, connections };
}

// Node Component
function BlueprintNode({
  node,
  onMouseDown,
  nodeRefs,
}: {
  node: Node;
  onMouseDown: (e: React.MouseEvent, nodeId: string) => void;
  nodeRefs: React.MutableRefObject<Map<string, HTMLDivElement>>;
}) {
  const getHeaderColor = () => {
    if (node.nodeType === 'event') return 'bg-red-600';
    if (node.nodeType === 'variable') return 'bg-green-600';
    return 'bg-blue-600';
  };

  return (
    <div
      ref={(el) => {
        if (el) nodeRefs.current.set(node.id, el);
      }}
      className="absolute select-none cursor-move"
      style={{ left: node.x, top: node.y }}
      onMouseDown={(e) => onMouseDown(e, node.id)}
    >
      <div className="rounded-lg overflow-hidden shadow-xl border border-gray-600 min-w-[180px]" style={{ backgroundColor: '#2a2a2a' }}>
        {/* Header */}
        <div className={`px-3 py-2 ${getHeaderColor()}`}>
          <span className="text-white text-sm font-semibold">{node.name}</span>
        </div>
        {/* Body */}
        <div className="px-2 py-2 flex">
          {/* Inputs */}
          <div className="flex flex-col gap-1 mr-4">
            {node.inputs.map((pin, idx) => (
              <div key={`in-${idx}`} className="flex items-center gap-2" data-pin={`${node.id}-input-${pin.name}`}>
                <div
                  className="w-3 h-3 rounded-full border-2"
                  style={{ backgroundColor: pin.color, borderColor: '#fff' }}
                />
                <span className="text-xs text-gray-300">{pin.name}</span>
              </div>
            ))}
          </div>
          {/* Outputs */}
          <div className="flex flex-col gap-1 ml-auto">
            {node.outputs.map((pin, idx) => (
              <div key={`out-${idx}`} className="flex items-center gap-2 justify-end" data-pin={`${node.id}-output-${pin.name}`}>
                <span className="text-xs text-gray-300">{pin.name}</span>
                <div
                  className="w-3 h-3 rounded-full border-2"
                  style={{ backgroundColor: pin.color, borderColor: '#fff' }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Main App
export function App() {
  const [input, setInput] = useState(defaultInput);
  const [nodes, setNodes] = useState<Node[]>([]);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [dragging, setDragging] = useState<string | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [showEditor, setShowEditor] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const MIN_ZOOM = 0.1;
  const MAX_ZOOM = 3;

  // Parse input on mount and when input changes
  const handleParse = useCallback(() => {
    const { nodes: parsedNodes, connections: parsedConnections } = parseInput(input);
    setNodes(parsedNodes);
    setConnections(parsedConnections);
  }, [input]);

  useEffect(() => {
    handleParse();
  }, []);

  const handleNodeMouseDown = (e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation();
    const node = nodes.find(n => n.id === nodeId);
    if (node) {
      setDragging(nodeId);
      setOffset({ 
        x: (e.clientX - pan.x) / zoom - node.x, 
        y: (e.clientY - pan.y) / zoom - node.y 
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (dragging) {
      setNodes(prev =>
        prev.map(n =>
          n.id === dragging
            ? { 
                ...n, 
                x: (e.clientX - pan.x) / zoom - offset.x, 
                y: (e.clientY - pan.y) / zoom - offset.y 
              }
            : n
        )
      );
    } else if (isPanning) {
      setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    setDragging(null);
    setIsPanning(false);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.target === containerRef.current || (e.target as HTMLElement).tagName === 'svg') {
      setIsPanning(true);
      setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;

    const rect = container.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Calculate zoom
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    const newZoom = Math.min(Math.max(zoom * delta, MIN_ZOOM), MAX_ZOOM);

    // Adjust pan to zoom towards mouse position
    const zoomRatio = newZoom / zoom;
    const newPanX = mouseX - (mouseX - pan.x) * zoomRatio;
    const newPanY = mouseY - (mouseY - pan.y) * zoomRatio;

    setZoom(newZoom);
    setPan({ x: newPanX, y: newPanY });
  };

  const handleZoomIn = () => {
    setZoom(prev => Math.min(prev * 1.2, MAX_ZOOM));
  };

  const handleZoomOut = () => {
    setZoom(prev => Math.max(prev * 0.8, MIN_ZOOM));
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  // Calculate connection paths
  const getConnectionPath = (conn: Connection): string | null => {
    const fromNodeEl = nodeRefs.current.get(conn.fromNode);
    const toNodeEl = nodeRefs.current.get(conn.toNode);

    if (!fromNodeEl || !toNodeEl) return null;

    const fromNode = nodes.find(n => n.id === conn.fromNode);
    const toNode = nodes.find(n => n.id === conn.toNode);

    if (!fromNode || !toNode) return null;

    const fromPinIndex = fromNode.outputs.findIndex(p => p.name === conn.fromPin);
    const toPinIndex = toNode.inputs.findIndex(p => p.name === conn.toPin);

    const startX = fromNode.x + fromNodeEl.offsetWidth - 6;
    const startY = fromNode.y + 40 + fromPinIndex * 20 + 6;
    const endX = toNode.x + 6;
    const endY = toNode.y + 40 + toPinIndex * 20 + 6;

    const controlOffset = Math.min(Math.abs(endX - startX) * 0.5, 150);

    return `M ${startX} ${startY} C ${startX + controlOffset} ${startY}, ${endX - controlOffset} ${endY}, ${endX} ${endY}`;
  };

  return (
    <div className="w-screen h-screen overflow-hidden bg-gray-900 flex flex-col">
      {/* Toolbar */}
      <div className="bg-gray-800 border-b border-gray-700 px-4 py-2 flex items-center gap-4 z-20">
        <h1 className="text-white font-bold text-lg">Blueprint Editor</h1>
        <button
          onClick={() => setShowEditor(!showEditor)}
          className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-sm font-medium transition-colors"
        >
          {showEditor ? 'Hide Editor' : 'Show Editor'}
        </button>
        <button
          onClick={handleParse}
          className="px-4 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded text-sm font-medium transition-colors"
        >
          Parse & Render
        </button>
        <div className="flex items-center gap-2 border-l border-gray-600 pl-4 ml-2">
          <button
            onClick={handleZoomOut}
            className="w-8 h-8 bg-gray-700 hover:bg-gray-600 text-white rounded flex items-center justify-center text-lg font-bold transition-colors"
          >
            −
          </button>
          <span className="text-gray-300 text-sm w-16 text-center">{Math.round(zoom * 100)}%</span>
          <button
            onClick={handleZoomIn}
            className="w-8 h-8 bg-gray-700 hover:bg-gray-600 text-white rounded flex items-center justify-center text-lg font-bold transition-colors"
          >
            +
          </button>
          <button
            onClick={handleResetView}
            className="px-3 py-1.5 bg-gray-700 hover:bg-gray-600 text-white rounded text-sm font-medium transition-colors"
          >
            Reset
          </button>
        </div>
        <span className="text-gray-400 text-sm">Scroll to zoom • Drag to pan</span>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Text Editor Panel */}
        {showEditor && (
          <div className="w-96 bg-gray-800 border-r border-gray-700 flex flex-col z-10">
            <div className="p-3 border-b border-gray-700">
              <h2 className="text-white font-semibold">Node Definitions</h2>
              <p className="text-gray-400 text-xs mt-1">
                Format: [NodeName] (PinName - Color) → [NodeName] (PinName - Color)
              </p>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 bg-gray-900 text-gray-200 p-3 font-mono text-xs resize-none focus:outline-none"
              placeholder="Enter node connections..."
            />
          </div>
        )}

        {/* Canvas */}
        <div
          ref={containerRef}
          className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing"
          onMouseDown={handleCanvasMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
        >
          {/* Grid Background */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none">
            <defs>
              <pattern 
                id="smallGrid" 
                width={20 * zoom} 
                height={20 * zoom} 
                patternUnits="userSpaceOnUse"
              >
                <path 
                  d={`M ${20 * zoom} 0 L 0 0 0 ${20 * zoom}`} 
                  fill="none" 
                  stroke="#374151" 
                  strokeWidth="0.5" 
                />
              </pattern>
              <pattern 
                id="grid" 
                width={100 * zoom} 
                height={100 * zoom} 
                patternUnits="userSpaceOnUse"
              >
                <rect width={100 * zoom} height={100 * zoom} fill="url(#smallGrid)" />
                <path 
                  d={`M ${100 * zoom} 0 L 0 0 0 ${100 * zoom}`} 
                  fill="none" 
                  stroke="#4b5563" 
                  strokeWidth="1" 
                />
              </pattern>
            </defs>
            <rect
              width="300%"
              height="300%"
              fill="url(#grid)"
              transform={`translate(${(pan.x % (100 * zoom)) - 100 * zoom}, ${(pan.y % (100 * zoom)) - 100 * zoom})`}
            />
          </svg>

          {/* Connections Layer */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ 
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0'
            }}
          >
            {connections.map((conn, idx) => {
              const path = getConnectionPath(conn);
              if (!path) return null;
              return (
                <g key={idx}>
                  <path
                    d={path}
                    fill="none"
                    stroke="#000"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <path
                    d={path}
                    fill="none"
                    stroke={conn.color}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </svg>

          {/* Nodes Layer */}
          <div
            className="absolute inset-0"
            style={{ 
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0'
            }}
          >
            {nodes.map(node => (
              <BlueprintNode
                key={node.id}
                node={node}
                onMouseDown={handleNodeMouseDown}
                nodeRefs={nodeRefs}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
