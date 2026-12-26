"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";
import { uploadClaimedRecords } from "@/practice/claimedUpload";
import { ownerChangedElsewhere, refreshLocalOwner } from "@/practice/localRecords";

export function LocalRecordsWatch() {
  const pathname = usePathname();

  useLayoutEffect(() => {
    refreshLocalOwner();
  }, [pathname]);

  useEffect(() => {
    void uploadClaimedRecords();
  }, [pathname]);

  useEffect(() => {
    const reloadForNewOwner = () => {
      if (document.visibilityState === "visible" && ownerChangedElsewhere()) window.location.reload();
    };
    document.addEventListener("visibilitychange", reloadForNewOwner);
    window.addEventListener("focus", reloadForNewOwner);
    window.addEventListener("pageshow", reloadForNewOwner);
    window.addEventListener("storage", reloadForNewOwner);
    return () => {
      document.removeEventListener("visibilitychange", reloadForNewOwner);
      window.removeEventListener("focus", reloadForNewOwner);
      window.removeEventListener("pageshow", reloadForNewOwner);
      window.removeEventListener("storage", reloadForNewOwner);
    };
  }, []);

  return null;
}
