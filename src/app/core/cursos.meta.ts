/** Datos de presentación de cada curso (el back solo entrega nombre y cantidad de lecciones). */

export type Grupo = 'fundamentos' | 'claude-code' | 'api' | 'mcp' | 'otros';

export interface InfoGrupo {
  titulo: string;
  color: string;
}

export const GRUPOS: Record<Grupo, InfoGrupo> = {
  fundamentos: { titulo: 'Comienza tu camino', color: '#5b5389' },
  'claude-code': { titulo: 'Claude Code', color: '#2f5d4c' },
  api: { titulo: 'Desarrolla con la API', color: '#7a4330' },
  mcp: { titulo: 'Model Context Protocol', color: '#2c5470' },
  otros: { titulo: 'Otros cursos', color: '#555049' },
};

interface InfoCurso {
  grupo: Grupo;
  descripcion: string;
}

const CURSOS: Record<string, InfoCurso> = {
  'AI Fluency - Marco y fundamentos': { grupo: 'fundamentos', descripcion: 'Uso responsable y efectivo de la IA con el marco de las 4D.' },
  'Capacidades y limitaciones de la IA': { grupo: 'fundamentos', descripcion: 'Qué hace bien la IA, dónde falla y cómo trabajar con ello.' },
  'Code 101': { grupo: 'fundamentos', descripcion: 'Claude 101: artifacts, conectores, skills, research y evaluaciones.' },
  'Claude Code 101': { grupo: 'claude-code', descripcion: 'Subagentes, hooks, MCP, skills y manejo del contexto.' },
  'Claude Code en acción': { grupo: 'claude-code', descripcion: 'Sesiones largas, CLAUDE.md, permisos, hooks, headless y plugins.' },
  'Introducción a los subagentes': { grupo: 'claude-code', descripcion: 'Crear y diseñar subagentes que trabajan en paralelo.' },
  'Introducción a las Agent Skills': { grupo: 'claude-code', descripcion: 'Crear, configurar, compartir y depurar skills.' },
  'Claude Plataform': { grupo: 'api', descripcion: 'Claude Platform 101: API, bucle de agente, herramientas y agentes gestionados.' },
  'Desarrollando con la Claude API': { grupo: 'api', descripcion: 'La API completa: prompts, evaluación, herramientas, RAG, caché y agentes.' },
  'Claude con Amazon Bedrock': { grupo: 'api', descripcion: 'El temario de la API usando Claude en AWS.' },
  'Claude en Google Cloud Vertex AI': { grupo: 'api', descripcion: 'El temario de la API usando Claude en Google Cloud.' },
  'Introducción a MCP': { grupo: 'mcp', descripcion: 'Servidores y clientes MCP: herramientas, recursos y prompts.' },
  'MCP - Temas avanzados': { grupo: 'mcp', descripcion: 'Muestreo, notificaciones, raíces y transportes de MCP.' },
};

export function infoCurso(curso: string): InfoCurso {
  return CURSOS[curso] ?? { grupo: 'otros', descripcion: 'Apuntes del curso.' };
}
