import { isIPv4, isIPv6 } from "node:net";

const IPV6_GROUPS = 8;
const NETWORK_GROUPS = 4;
const MAPPED_IPV4_GROUPS = [0, 0, 0, 0, 0, 0xffff];

function parseGroups(part: string): number[] {
  if (part === "") return [];
  return part.split(":").flatMap((group) => {
    if (!group.includes(".")) return [parseInt(group, 16)];
    const [first, second, third, fourth] = group.split(".").map(Number);
    return [first * 256 + second, third * 256 + fourth];
  });
}

function expandIPv6(address: string): number[] {
  const [head, tail = ""] = address.split("::");
  const start = parseGroups(head);
  const end = parseGroups(tail);
  const zeros = Array.from({ length: IPV6_GROUPS - start.length - end.length }, () => 0);
  return [...start, ...zeros, ...end];
}

export function visitorNetwork(raw: string | null): string | null {
  const address = raw?.trim() ?? "";
  if (isIPv4(address)) return address;
  if (!isIPv6(address) || address.includes("%")) return null;
  const groups = expandIPv6(address);
  if (MAPPED_IPV4_GROUPS.every((group, index) => groups[index] === group)) {
    return groups
      .slice(MAPPED_IPV4_GROUPS.length)
      .flatMap((group) => [group >> 8, group & 0xff])
      .join(".");
  }
  const network = groups.slice(0, NETWORK_GROUPS).map((group) => group.toString(16));
  return `${network.join(":")}::/64`;
}
