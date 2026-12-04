"use client";

import { useEffect, useRef } from "react";
import Image, { type ImageProps } from "next/image";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib/utils";

type MotionSafeImageProps = Omit<ImageProps, "src" | "onError"> & {
  src: string;
  onError?: () => void;
};

/** Under reduced motion, draws only the first frame; a visible canvas needs no CORS. */
export function MotionSafeImage(props: MotionSafeImageProps) {
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  if (!reduceMotion) return <Image {...props} alt={props.alt} />;
  return <FirstFrame {...props} />;
}

function FirstFrame({ src, alt, className, onError }: MotionSafeImageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  useEffect(() => {
    const img = new window.Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d")?.drawImage(img, 0, 0);
    };
    img.onerror = () => onErrorRef.current?.();
    img.src = src;
    return () => {
      img.onload = null;
      img.onerror = null;
    };
  }, [src]);

  return (
    <canvas
      ref={canvasRef}
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={cn("absolute inset-0 size-full", className)}
    />
  );
}
