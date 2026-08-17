// Some agents request the singular /llm.txt — serve the same payload so
// neither spelling 404s.
export { GET } from '../llms.txt/route';
