"use client";

import { AppFeedback } from "@/components/brand/app-feedback";
import { SplashScreen } from "@/components/brand/splash-screen";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider>
      <SplashScreen />
      <AppFeedback />
      {children}
      <Toaster position="top-right" richColors closeButton duration={4000} />
    </TooltipProvider>
  );
}
