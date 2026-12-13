import { createContext } from 'react';

/** Hosts can render a selected event in place while canonical links remain shareable. */
export const EventSelectionContext = createContext<((eventId: string) => void) | null>(null);
