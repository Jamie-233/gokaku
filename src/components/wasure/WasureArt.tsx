import Image, { type StaticImageData } from "next/image";
import allCorrect from "@/assets/wasure/all-correct.svg";
import bodyFat from "@/assets/wasure/body-fat.svg";
import bodyNormal from "@/assets/wasure/body-normal.svg";
import bodyThin from "@/assets/wasure/body-thin.svg";
import eatWords from "@/assets/wasure/eat-words.svg";
import hero from "@/assets/wasure/hero.svg";
import hungryPush from "@/assets/wasure/hungry-push.svg";
import passed from "@/assets/wasure/passed.svg";
import wrongAnswer from "@/assets/wasure/wrong-answer.svg";

const SCENES = {
  hero,
  "eat-words": eatWords,
  "wrong-answer": wrongAnswer,
  "all-correct": allCorrect,
  "hungry-push": hungryPush,
  passed,
  "body-thin": bodyThin,
  "body-normal": bodyNormal,
  "body-fat": bodyFat,
} satisfies Record<string, StaticImageData>;

export type WasureScene = keyof typeof SCENES;

export function WasureArt({
  scene,
  className = "size-28",
  priority = false,
}: {
  scene: WasureScene;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={SCENES[scene]}
      alt=""
      aria-hidden
      unoptimized
      priority={priority}
      draggable={false}
      className={`wasure-sticker inline-block select-none ${className}`}
    />
  );
}
