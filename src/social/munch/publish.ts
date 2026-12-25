import type { MunchPlatform, MunchPost } from "./caption.ts";

export function postText(post: MunchPost): string {
  return post.title === null ? post.text : `${post.title}\n\n${post.text}`;
}

const PUBLISH_PAGES: Readonly<Record<MunchPlatform, string>> = {
  youtube: "https://www.youtube.com/upload",
  instagram: "https://www.instagram.com/",
  tiktok: "https://www.tiktok.com/upload",
  x: "https://x.com/intent/post",
  facebook: "https://www.facebook.com/",
  xiaohongshu: "https://creator.xiaohongshu.com/publish/publish",
};

export function publishPage(post: MunchPost): string {
  const page = PUBLISH_PAGES[post.platform];
  return post.platform === "x" ? `${page}?text=${encodeURIComponent(postText(post))}` : page;
}
