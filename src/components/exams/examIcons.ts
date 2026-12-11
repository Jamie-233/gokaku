import type { StaticImageData } from "next/image";
import eiken from "@/assets/wasure/exams/eiken.svg";
import itpassport from "@/assets/wasure/exams/itpassport.svg";
import jlpt from "@/assets/wasure/exams/jlpt.svg";
import toeic from "@/assets/wasure/exams/toeic.svg";
import type { ExamId } from "@/domain/exams";

export const EXAM_ICONS: Record<ExamId, StaticImageData> = { jlpt, toeic, itpassport, eiken };
