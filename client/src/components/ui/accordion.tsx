/**
 * Accordion Component - Collapsible Sections
 */

import { createContext, useContext, useState, ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface AccordionContextProps {
  openItems: string[];
  toggleItem: (id: string) => void;
}

const AccordionContext = createContext<AccordionContextProps | undefined>(undefined);

function useAccordion() {
  const context = useContext(AccordionContext);
  if (!context) throw new Error("useAccordion must be used within Accordion");
  return context;
}

interface AccordionProps {
  children: ReactNode;
  defaultOpen?: string[];
  className?: string;
}

export function Accordion({ children, defaultOpen = [], className = "" }: AccordionProps) {
  const [openItems, setOpenItems] = useState<string[]>(defaultOpen);

  const toggleItem = (id: string) => {
    setOpenItems(prev => 
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  return (
    <AccordionContext.Provider value={{ openItems, toggleItem }}>
      <div className={`space-y-3 ${className}`}>
        {children}
      </div>
    </AccordionContext.Provider>
  );
}

interface AccordionItemProps {
  id: string;
  icon?: any;
  iconColor?: string;
  iconBg?: string;
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  children: ReactNode;
}

export function AccordionItem({ 
  id, 
  icon: Icon, 
  iconColor = "text-primary", 
  iconBg = "bg-primary/10",
  title, 
  subtitle, 
  badge,
  children 
}: AccordionItemProps) {
  const { openItems, toggleItem } = useAccordion();
  const isOpen = openItems.includes(id);

  return (
    <div className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden hover:border-white/20 transition-colors">
      {/* Header */}
      <button
        onClick={() => toggleItem(id)}
        className="w-full p-4 flex items-center justify-between gap-3 text-right hover:bg-white/5 transition-colors"
      >
        <div className="flex items-center gap-3 flex-1 min-w-0">
          {Icon && (
            <div className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center shrink-0`}>
              <Icon className={`w-5 h-5 ${iconColor}`} />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 justify-between">
              <h3 className="font-semibold text-sm">{title}</h3>
              {badge && <div className="shrink-0">{badge}</div>}
            </div>
            {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
        </div>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          className="shrink-0"
        >
          <ChevronDown className="w-5 h-5 text-muted-foreground" />
        </motion.div>
      </button>

      {/* Content */}
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="p-4 pt-0 border-t border-white/5">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
