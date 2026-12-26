
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

type HeroSlideshowProps = {
  images: string[];
  children: ReactNode;
};

const DISPLAY_TIME = 4000;
const TRANSITION_TIME = 700;

export default function HeroSlideshow({
  images,
  children,
}: HeroSlideshowProps) {
  const slides = useMemo(() => {
    if (images.length < 2) return images;
    return [images[images.length - 1], ...images, images[0]];
  }, [images]);

  const [index, setIndex] = useState(1);
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);

  const transitioning = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const move = useCallback((direction: number) => {
    if (images.length < 2 || transitioning.current) return;

    clearTimer();
    transitioning.current = true;
    setAnimate(true);
    setIndex((current) => current + direction);
  }, [images.length, clearTimer]);

  const showNext = useCallback(() => move(1), [move]);
  const showPrevious = useCallback(() => move(-1), [move]);

  const handleTransitionEnd = useCallback(() => {
    if (!transitioning.current) return;

    if (index === slides.length - 1) {
      setAnimate(false);
      setIndex(1);
    } else if (index === 0) {
      setAnimate(false);
      setIndex(images.length);
    }

    transitioning.current = false;
  }, [index, slides.length, images.length]);

  useEffect(() => {
    if (images.length < 2 || paused) return;

    timerRef.current = setTimeout(() => {
      if (!transitioning.current) {
        transitioning.current = true;
        setAnimate(true);
        setIndex((current) => current + 1);
      }
    }, DISPLAY_TIME);

    return clearTimer;
  }, [index, images.length, paused, clearTimer]);

  useEffect(() => {
    return () => clearTimer();
  }, [clearTimer]);

  return (
    <section
      className="hero hero-carousel"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          setPaused(false);
        }
      }}
    >
      <style>{`
        .hero-carousel {
          position: relative;
          min-height: 480px;
          overflow: hidden;
          isolation: isolate;
          background: #080808;
        }

        .hero-carousel-track {
          position: absolute;
          inset: 0;
          z-index: 0;
          display: flex;
          height: 100%;
          width: 100%;
          will-change: transform;
        }

        .hero-carousel-slide {
          position: relative;
          flex: 0 0 100%;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background: #080808;
        }

        .hero-carousel-slide img {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
          object-position: center 48%;
          image-rendering: auto;
        }

        .hero-carousel-shade {
          position: absolute;
          inset: 0;
          z-index: 1;
          pointer-events: none;
          background: linear-gradient(
            90deg,
            rgba(0,0,0,.86),
            rgba(0,0,0,.48)
          );
        }

        .hero-carousel-content {
          position: relative;
          z-index: 2;
          width: 100%;
        }

        .hero-carousel-arrow {
          position: absolute;
          z-index: 3;
          top: 50%;
          transform: translateY(-50%);
          display: flex;
          align-items: center;
          justify-content: center;
          width: 48px;
          height: 60px;
          border: 1px solid rgba(250,204,21,.75);
          border-radius: 10px;
          background: rgba(0,0,0,.72);
          color: #facc15;
          font-size: 38px;
          line-height: 1;
          cursor: pointer;
          transition: background .2s ease, color .2s ease;
        }

        .hero-carousel-arrow:hover {
          background: #facc15;
          color: #080808;
        }

        .hero-carousel-arrow:focus-visible {
          outline: 2px solid #fff;
          outline-offset: 3px;
        }

        .hero-carousel-prev { left: 18px; }
        .hero-carousel-next { right: 18px; }

        @media (max-width: 640px) {
          .hero-carousel { min-height: 410px; }

          .hero-carousel-arrow {
            width: 36px;
            height: 48px;
            font-size: 29px;
          }

          .hero-carousel-prev { left: 8px; }
          .hero-carousel-next { right: 8px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .hero-carousel-track {
            transition-duration: .01ms !important;
          }
        }
      `}</style>

      <div
        className="hero-carousel-track"
        onTransitionEnd={handleTransitionEnd}
        style={{
          transform: `translateX(-${index * 100}%)`,
          transition: animate
            ? `transform ${TRANSITION_TIME}ms ease-in-out`
            : "none",
        }}
        aria-hidden="true"
      >
        {slides.map((image, slideIndex) => (
          <div
            key={`${image}-${slideIndex}`}
            className="hero-carousel-slide"
          >
            <img
              src={image}
              alt=""
              loading={slideIndex <= 1 ? "eager" : "lazy"}
              fetchPriority={slideIndex === 1 ? "high" : "auto"}
              draggable={false}
            />
          </div>
        ))}
      </div>

      <div className="hero-carousel-shade" aria-hidden="true" />

      <div className="hero-carousel-content">
        {children}
      </div>

      {images.length > 1 && (
        <>
          <button
            type="button"
            className="hero-carousel-arrow hero-carousel-prev"
            onClick={showPrevious}
            aria-label="Show previous background image"
            title="Previous image"
          >
            ‹
          </button>

          <button
            type="button"
            className="hero-carousel-arrow hero-carousel-next"
            onClick={showNext}
            aria-label="Show next background image"
            title="Next image"
          >
            ›
          </button>
        </>
      )}
    </section>
  );
}
