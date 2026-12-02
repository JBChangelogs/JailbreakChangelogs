import { useEffect, useState, type RefObject } from "react";

export function useScrolledPastHeader(
  ref: RefObject<Element | null>,
  key?: unknown,
) {
  const [past, setPast] = useState(false);

  useEffect(() => {
    let observer: IntersectionObserver | undefined;
    let frame: number;
    const observe = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const element = ref.current;
        if (!element) return;
        const headerHeight =
          parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue(
              "--header-height",
            ),
          ) || 0;
        observer?.disconnect();
        observer = new IntersectionObserver(
          ([entry]) => {
            setPast(
              !entry.isIntersecting &&
                entry.boundingClientRect.bottom <= headerHeight,
            );
          },
          { rootMargin: `-${headerHeight}px 0px 0px 0px` },
        );
        observer.observe(element);
      });
    };
    observe();
    window.addEventListener("resize", observe);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", observe);
    };
  }, [ref, key]);

  return past;
}
