import { createElement, type ComponentProps } from "react";
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

const { Link: LocaleLink, usePathname, useRouter } = createNavigation(routing);

type LinkProps = ComponentProps<typeof LocaleLink>;

const HOME_SECTION = "/#";

function withoutSlashBeforeHash(href: LinkProps["href"]): LinkProps["href"] {
  return typeof href === "string" && href.startsWith(HOME_SECTION) ? { pathname: "/", hash: href.slice(HOME_SECTION.length) } : href;
}

export function Link({ href, ...props }: LinkProps) {
  return createElement(LocaleLink, { ...props, href: withoutSlashBeforeHash(href) });
}

export { usePathname, useRouter };
