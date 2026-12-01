"use client";

import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import keyPressSoundUrl from "@/assets/audio/key-press.wav";

const NEON_COLORS = [
  "#ef4444", // red
  "#f97316", // orange
  "#f59e0b", // amber
  "#84cc16", // lime
  "#10b981", // emerald
  "#06b6d4", // cyan
  "#3b82f6", // blue
  "#6366f1", // indigo
  "#8b5cf6", // violet
  "#d946ef", // fuchsia
  "#ec4899", // pink
];

const getRandomColor = () => NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)];

const SHIFT_SYMBOL_TO_BASE: Record<string, string> = {
  "~": "`",
  "!": "1",
  "@": "2",
  "#": "3",
  $: "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0",
  _: "-",
  "+": "=",
  "{": "[",
  "}": "]",
  "|": "\\",
  ":": ";",
  '"': "'",
  "<": ",",
  ">": ".",
  "?": "/",
};

function normalizeKey(rawKey: string): string {
  if (SHIFT_SYMBOL_TO_BASE[rawKey]) return SHIFT_SYMBOL_TO_BASE[rawKey];
  if (rawKey.length === 1 && /[A-Z]/.test(rawKey)) return rawKey.toLowerCase();
  return rawKey;
}

let sharedAudioCtx: AudioContext | null = null;
let decodedKeyBuffer: AudioBuffer | null = null;
let loadingBufferPromise: Promise<AudioBuffer | null> | null = null;

async function getAudioContext(): Promise<AudioContext | null> {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === "suspended") {
    try {
      await sharedAudioCtx.resume();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

async function getKeyBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (decodedKeyBuffer) return decodedKeyBuffer;
  if (!loadingBufferPromise) {
    loadingBufferPromise = fetch(keyPressSoundUrl)
      .then((res) => res.arrayBuffer())
      .then((arr) => ctx.decodeAudioData(arr))
      .then((buf) => {
        decodedKeyBuffer = buf;
        return buf;
      })
      .catch(() => null);
  }
  return loadingBufferPromise;
}

async function playKeySound(key: string) {
  const ctx = await getAudioContext();
  if (!ctx || ctx.state !== "running") return;

  const buffer = await getKeyBuffer(ctx);
  if (!buffer) return;

  const isLargeKey = key === " " || key === "Enter" || key === "Backspace";
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = isLargeKey
    ? 0.85 + Math.random() * 0.05
    : 0.96 + Math.random() * 0.09;

  const gainNode = ctx.createGain();
  gainNode.gain.value = isLargeKey ? 1.85 : 1.55;

  source.connect(gainNode);
  gainNode.connect(ctx.destination);
  source.start(0);
}

export const Component = () => {
  const [activeKeys, setActiveKeys] = useState<Record<string, string>>({});
  const [capsLock, setCapsLock] = useState(false);
  const [shift, setShift] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState<number>(680);

  useEffect(() => {
    if (!containerRef.current) return;
    setContainerWidth(containerRef.current.getBoundingClientRect().width);

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setContainerWidth(entry.contentRect.width);
      }
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = normalizeKey(e.key);
      if (!e.repeat) {
        playKeySound(key);
      }

      setActiveKeys((prev) => {
        if (prev[key]) return prev;
        return { ...prev, [key]: getRandomColor() };
      });

      if (e.key === "CapsLock") setCapsLock((prev) => !prev);
      if (e.key === "Shift") setShift(true);
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = normalizeKey(e.key);
      setActiveKeys((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });

      if (e.key === "Shift") setShift(false);
    };

    const handleBlur = () => {
      setActiveKeys({});
      setShift(false);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, []);

  const handleKeyPress = (key: string) => {
    void playKeySound(key);
    const color = getRandomColor();
    setActiveKeys((prev) => ({ ...prev, [key]: color }));

    setTimeout(() => {
      setActiveKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }, 180);

    if (key === "CapsLock") {
      setCapsLock((prev) => !prev);
    } else if (key === "Shift") {
      setShift((prev) => !prev);
    } else if (shift) {
      setShift(false);
    }
  };

  const getKeyDisplay = (key: string, shiftSymbol?: string) => {
    if (key.length === 1 && /[a-z]/.test(key)) {
      return capsLock || shift ? key.toUpperCase() : key.toUpperCase();
    }
    return shift && shiftSymbol ? shiftSymbol : key;
  };

  const KeyButton = ({
    children,
    subLabel,
    className = "",
    variant = "outline" as const,
    onClick,
    pressedColor,
    isActive = false,
    size = "default",
  }: {
    children: React.ReactNode;
    subLabel?: React.ReactNode;
    className?: string;
    variant?: "outline" | "secondary" | "default";
    onClick?: () => void;
    pressedColor?: string;
    isActive?: boolean;
    size?: "sm" | "default" | "lg" | "xl";
  }) => {
    const sizeClasses = {
      sm: "h-9 w-9 text-[10px] px-0",
      default: "h-11 w-[43px] text-xs px-0",
      lg: "h-11 w-16 text-xs px-0",
      xl: "h-11 w-20 text-xs px-0",
    };

    const activeStyle = pressedColor
      ? {
          borderColor: pressedColor,
          color: pressedColor,
          boxShadow: `0 0 12px ${pressedColor}88, 0 0 20px ${pressedColor}44, inset 0 0 6px ${pressedColor}33`,
          transform: "translateY(2px) scale(0.96)",
        }
      : undefined;

    return (
      <Button
        type="button"
        variant={isActive ? "default" : variant}
        onClick={onClick}
        style={activeStyle}
        className={`
          ${sizeClasses[size]}
          relative flex flex-col items-center justify-center font-sans font-medium transition-[transform,box-shadow,border-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] select-none cursor-pointer px-0 rounded-lg
          bg-zinc-100 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100
          border border-zinc-300/80 dark:border-zinc-700/80
          ${
            !pressedColor
              ? "shadow-[0_3px_0_0_#d4d4d8,0_4px_6px_-1px_rgba(0,0,0,0.08)] dark:shadow-[0_3px_0_0_#18181b,0_4px_6px_-1px_rgba(0,0,0,0.5)] hover:translate-y-[1px] hover:shadow-[0_2px_0_0_#d4d4d8] dark:hover:shadow-[0_2px_0_0_#18181b] active:translate-y-[2px] active:shadow-none"
              : ""
          }
          ${className}
        `}
      >
        {subLabel && (
          <span className="font-mono text-zinc-400 dark:text-zinc-500 absolute top-1 left-1.5 text-[9px] font-normal leading-none">
            {subLabel}
          </span>
        )}
        <span className={`${subLabel ? "pt-1.5" : ""} font-medium tracking-tight text-[11px] sm:text-xs`}>
          {children}
        </span>
      </Button>
    );
  };

  const numberRow = [
    { key: "`", shiftSymbol: "~" },
    { key: "1", shiftSymbol: "!" },
    { key: "2", shiftSymbol: "@" },
    { key: "3", shiftSymbol: "#" },
    { key: "4", shiftSymbol: "$" },
    { key: "5", shiftSymbol: "%" },
    { key: "6", shiftSymbol: "^" },
    { key: "7", shiftSymbol: "&" },
    { key: "8", shiftSymbol: "*" },
    { key: "9", shiftSymbol: "(" },
    { key: "0", shiftSymbol: ")" },
    { key: "-", shiftSymbol: "_" },
    { key: "=", shiftSymbol: "+" },
  ];

  const topRow = [
    { key: "q" },
    { key: "w" },
    { key: "e" },
    { key: "r" },
    { key: "t" },
    { key: "y" },
    { key: "u" },
    { key: "i" },
    { key: "o" },
    { key: "p" },
    { key: "[", shiftSymbol: "{" },
    { key: "]", shiftSymbol: "}" },
    { key: "\\", shiftSymbol: "|" },
  ];

  const middleRow = [
    { key: "a" },
    { key: "s" },
    { key: "d" },
    { key: "f" },
    { key: "g" },
    { key: "h" },
    { key: "j" },
    { key: "k" },
    { key: "l" },
    { key: ";", shiftSymbol: ":" },
    { key: "'", shiftSymbol: '"' },
  ];

  const bottomRow = [
    { key: "z" },
    { key: "x" },
    { key: "c" },
    { key: "v" },
    { key: "b" },
    { key: "n" },
    { key: "m" },
    { key: ",", shiftSymbol: "<" },
    { key: ".", shiftSymbol: ">" },
    { key: "/", shiftSymbol: "?" },
  ];

  const baseWidth = 672;
  const baseHeight = 250;
  const scale = Math.min(1, containerWidth / baseWidth);

  return (
    <div
      ref={containerRef}
      className="flex justify-center w-full select-none py-1 overflow-visible"
    >
      <div
        style={{
          width: `${scale * baseWidth}px`,
          height: `${scale * baseHeight}px`,
        }}
        className="relative flex-shrink-0 overflow-visible"
      >
        <div
          style={{
            width: `${baseWidth}px`,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
          className="absolute top-0 left-0 flex flex-col gap-1.5 px-0 py-1"
        >
          {/* Number Row */}
          <div className="flex justify-between gap-1">
            {numberRow.map((item) => (
              <KeyButton
                key={item.key}
                onClick={() => handleKeyPress(item.key)}
                pressedColor={activeKeys[item.key]}
                subLabel={item.shiftSymbol}
              >
                {getKeyDisplay(item.key, item.shiftSymbol)}
              </KeyButton>
            ))}
            <KeyButton
              onClick={() => handleKeyPress("Backspace")}
              pressedColor={activeKeys["Backspace"]}
              className="w-[61px]"
            >
              ⌫
            </KeyButton>
          </div>

          {/* Top Row */}
          <div className="flex justify-between gap-1">
            <KeyButton
              className="w-[61px]"
              onClick={() => handleKeyPress("Tab")}
              pressedColor={activeKeys["Tab"]}
            >
              Tab
            </KeyButton>
            {topRow.map((item) => (
              <KeyButton
                key={item.key}
                onClick={() => handleKeyPress(item.key)}
                pressedColor={activeKeys[item.key]}
                subLabel={item.shiftSymbol}
              >
                {getKeyDisplay(item.key, item.shiftSymbol)}
              </KeyButton>
            ))}
          </div>

          {/* Middle Row */}
          <div className="flex justify-between gap-1">
            <KeyButton
              className="w-[75px]"
              onClick={() => handleKeyPress("CapsLock")}
              pressedColor={activeKeys["CapsLock"]}
              isActive={capsLock}
            >
              Caps
            </KeyButton>
            {middleRow.map((item) => (
              <KeyButton
                key={item.key}
                onClick={() => handleKeyPress(item.key)}
                pressedColor={activeKeys[item.key]}
                subLabel={item.shiftSymbol}
              >
                {getKeyDisplay(item.key, item.shiftSymbol)}
              </KeyButton>
            ))}
            <KeyButton
              className="w-[76px]"
              onClick={() => handleKeyPress("Enter")}
              pressedColor={activeKeys["Enter"]}
            >
              Enter
            </KeyButton>
          </div>

          {/* Bottom Row */}
          <div className="flex justify-between gap-1">
            <KeyButton
              className="w-[99px]"
              onClick={() => handleKeyPress("Shift")}
              pressedColor={activeKeys["Shift"]}
              isActive={shift}
            >
              Shift
            </KeyButton>
            {bottomRow.map((item) => (
              <KeyButton
                key={item.key}
                onClick={() => handleKeyPress(item.key)}
                pressedColor={activeKeys[item.key]}
                subLabel={item.shiftSymbol}
              >
                {getKeyDisplay(item.key, item.shiftSymbol)}
              </KeyButton>
            ))}
            <KeyButton
              className="w-[99px]"
              onClick={() => handleKeyPress("Shift")}
              pressedColor={activeKeys["Shift"]}
              isActive={shift}
            >
              Shift
            </KeyButton>
          </div>

          {/* Space Row */}
          <div className="flex justify-between gap-1">
            <KeyButton
              className="w-[59px]"
              onClick={() => handleKeyPress("Control")}
              pressedColor={activeKeys["Control"]}
            >
              Ctrl
            </KeyButton>
            <KeyButton
              className="w-[59px]"
              onClick={() => handleKeyPress("Meta")}
              pressedColor={activeKeys["Meta"]}
            >
              <svg className="w-3.5 h-3.5 fill-current opacity-90" viewBox="0 0 16 16">
                <path d="M0 0h7.2v7.2H0V0zm8.8 0H16v7.2H8.8V0zM0 8.8h7.2V16H0V8.8zm8.8 0H16V16H8.8V8.8z" />
              </svg>
            </KeyButton>
            <KeyButton
              className="w-[59px]"
              onClick={() => handleKeyPress("Alt")}
              pressedColor={activeKeys["Alt"]}
            >
              Alt
            </KeyButton>
            <KeyButton
              className="w-[294px]"
              onClick={() => handleKeyPress(" ")}
              pressedColor={activeKeys[" "]}
            >
              {" "}
            </KeyButton>
            <KeyButton
              className="w-[59px]"
              onClick={() => handleKeyPress("Alt")}
              pressedColor={activeKeys["Alt"]}
            >
              Alt
            </KeyButton>
            <KeyButton
              className="w-[59px]"
              onClick={() => handleKeyPress("ContextMenu")}
              pressedColor={activeKeys["ContextMenu"]}
            >
              ☰
            </KeyButton>
            <KeyButton
              className="w-[59px]"
              onClick={() => handleKeyPress("Control")}
              pressedColor={activeKeys["Control"]}
            >
              Ctrl
            </KeyButton>
          </div>
        </div>
      </div>
    </div>
  );
};
