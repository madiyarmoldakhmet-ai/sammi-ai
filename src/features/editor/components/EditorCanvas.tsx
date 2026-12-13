import { useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { Circle, Group, Image as KonvaImage, Layer, Line, Rect, Shape, Stage, Text, Transformer } from 'react-konva';
import type { DesignElement } from '@/shared/schemas/designSpec';
import { isSafeImageSrc } from '../model/images';
import type { GroupNode, ImageNode, Scene, SceneNode } from '../model/nodes';

interface Props {
  scene: Scene;
  selectedId: string | null;
  /** `fromCanvas` is true when the user clicked or dragged a part on the canvas. */
  onSelect: (id: string | null, fromCanvas: boolean) => void;
  onTransform: (id: string, patch: Pick<DesignElement, 'x' | 'y' | 'width' | 'height' | 'rotation'>) => void;
}

/** Decoded pictures, kept between renders so a redraw (every edit rebuilds the scene) never flickers. Small LRU. */
const decoded = new Map<string, HTMLImageElement>();
const DECODED_LIMIT = 24;
const isReady = (img: HTMLImageElement | undefined): img is HTMLImageElement => img !== undefined && img.complete && img.naturalWidth > 0;

/** Loads a data: URL into an HTMLImageElement for Konva. Same-origin data, so the canvas stays untainted and can be exported. */
function useDecodedImage(src: string): HTMLImageElement | null {
  const [, rerender] = useState(0);
  const hit = decoded.get(src);
  useEffect(() => {
    if (isReady(decoded.get(src)) || !isSafeImageSrc(src)) return;
    let live = true;
    const img = new window.Image();
    img.onload = () => {
      decoded.delete(src);
      decoded.set(src, img);
      if (decoded.size > DECODED_LIMIT) decoded.delete(decoded.keys().next().value as string);
      if (live) rerender((n) => n + 1);
    };
    img.onerror = () => console.error('An image could not be decoded for the canvas.');
    img.src = src;
    return () => { live = false; img.onload = null; img.onerror = null; };
  }, [src]);
  return isReady(hit) ? hit : null;
}

function ImagePrimitive({ node }: { node: ImageNode }) {
  const img = useDecodedImage(node.src);
  return img ? <KonvaImage image={img} x={node.x} y={node.y} width={node.w} height={node.h} opacity={node.opacity} listening={false} /> : null;
}

/** Draws one non-interactive primitive. */
function Primitive({ node }: { node: SceneNode }) {
  switch (node.t) {
    case 'poly':
      return <Line points={node.points} closed={node.closed} fill={node.fill} stroke={node.stroke} strokeWidth={node.strokeWidth} opacity={node.opacity} dash={node.dash} lineJoin="round" lineCap="round" listening={false} />;
    case 'circle':
      return <Circle x={node.cx} y={node.cy} radius={node.r} fill={node.fill} stroke={node.stroke} strokeWidth={node.strokeWidth} opacity={node.opacity} listening={false} />;
    case 'rect':
      return <Rect x={node.x} y={node.y} width={node.w} height={node.h} cornerRadius={node.radius} fill={node.fill} stroke={node.stroke} strokeWidth={node.strokeWidth} opacity={node.opacity} dash={node.dash} listening={node.hit === true} />;
    case 'text':
      return <Text x={node.x} y={node.y} width={node.w} height={node.h} text={node.text} fontSize={node.fontSize} fill={node.fill} align="center" verticalAlign="middle" fontStyle="600" fontFamily="Geist, system-ui, sans-serif" listening={false} />;
    case 'segs':
      return (
        <Shape
          listening={false} stroke={node.stroke} strokeWidth={node.strokeWidth} opacity={node.opacity} fillEnabled={false}
          sceneFunc={(ctx, shape) => {
            ctx.beginPath();
            for (let i = 0; i + 3 < node.points.length; i += 4) {
              ctx.moveTo(node.points[i]!, node.points[i + 1]!);
              ctx.lineTo(node.points[i + 2]!, node.points[i + 3]!);
            }
            ctx.strokeShape(shape);
          }}
        />
      );
    case 'dots':
      return (
        <Shape
          listening={false} fill={node.fill} opacity={node.opacity} strokeEnabled={false}
          sceneFunc={(ctx, shape) => {
            ctx.beginPath();
            for (let i = 0; i + 1 < node.points.length; i += 2) {
              const x = node.points[i]!, y = node.points[i + 1]!;
              ctx.moveTo(x + node.r, y);
              ctx.arc(x, y, node.r, 0, Math.PI * 2, false);
            }
            ctx.fillShape(shape);
          }}
        />
      );
    case 'image':
      return <ImagePrimitive node={node} />;
    case 'group':
      return null; // groups are rendered by the canvas itself
  }
}

export function EditorCanvas({ scene, selectedId, onSelect, onTransform }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(360);
  const nodeRefs = useRef(new Map<string, Konva.Group>());
  const trRef = useRef<Konva.Transformer>(null);

  // Fit the canvas to its container; the whole scene scales uniformly, so it works from phones to desktops.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(240, Math.floor(el.clientWidth)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scale = width / scene.width;
  const groups = scene.nodes.filter((n): n is GroupNode => n.t === 'group');
  const selected = groups.find((g) => g.id === selectedId);

  // Attach the transform handles to the selected part (unless it is locked).
  useEffect(() => {
    const tr = trRef.current;
    if (!tr) return;
    const node = selected && !selected.locked && selected.id ? nodeRefs.current.get(selected.id) : undefined;
    tr.nodes(node ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selected, scene]);

  // Converts the node's new position/scale back into spec coordinates, then resets the scale so the model stays the source of truth.
  function commit(g: GroupNode, node: Konva.Group) {
    if (!g.id) return;
    const w = g.w * node.scaleX();
    const h = g.h * node.scaleY();
    node.scaleX(1);
    node.scaleY(1);
    onTransform(g.id, {
      x: (node.x() - w / 2) / scene.width, y: (node.y() - h / 2) / scene.height,
      width: w / scene.width, height: h / scene.height, rotation: node.rotation(),
    });
  }

  return (
    <div ref={wrapRef} className="w-full touch-none">
      <Stage
        width={width} height={scene.height * scale} scaleX={scale} scaleY={scale}
        onMouseDown={(e) => { if (e.target === e.target.getStage()) onSelect(null, true); }}
        onTouchStart={(e) => { if (e.target === e.target.getStage()) onSelect(null, true); }}
      >
        <Layer>
          {scene.nodes.map((n, i) => (n.t === 'group' ? null : <Primitive key={i} node={n} />))}
          {groups.map((g) => (
            <Group
              key={g.id}
              ref={(node) => {
                if (!g.id) return;
                if (node) nodeRefs.current.set(g.id, node);
                else nodeRefs.current.delete(g.id);
              }}
              x={g.x} y={g.y} rotation={g.rotation} offsetX={g.offsetX} offsetY={g.offsetY} draggable={!g.locked}
              onClick={() => onSelect(g.id ?? null, true)} onTap={() => onSelect(g.id ?? null, true)}
              onDragStart={() => onSelect(g.id ?? null, true)}
              onDragEnd={(e) => commit(g, e.target as Konva.Group)}
              onTransformEnd={(e) => commit(g, e.target as Konva.Group)}
            >
              {g.children.map((c, i) => <Primitive key={i} node={c} />)}
            </Group>
          ))}
          <Transformer
            ref={trRef} rotateEnabled keepRatio={selected?.lockAspect ?? false} anchorSize={14}
            borderStroke="#7C3AED" anchorStroke="#7C3AED" anchorFill="#FFFFFF"
            boundBoxFunc={(oldBox, newBox) => (newBox.width < 12 || newBox.height < 12 ? oldBox : newBox)}
          />
        </Layer>
      </Stage>
    </div>
  );
}
