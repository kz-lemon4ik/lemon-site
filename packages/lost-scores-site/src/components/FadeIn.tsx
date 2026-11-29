import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { useMotion } from "@/lib/motion";

export default function FadeIn({ show, children }: { show: string; children: ReactNode }) {
  const { enabled: moving } = useMotion();
  return (
    <motion.div
      key={show}
      initial={moving ? { opacity: 0, y: 6 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
