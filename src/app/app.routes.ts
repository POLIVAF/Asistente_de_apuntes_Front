import { Routes } from '@angular/router';

import { Chat } from './features/chat/chat';
import { CursosPagina } from './features/cursos/cursos';
import { LeccionPagina } from './features/leccion/leccion';

export const routes: Routes = [
  { path: '', component: CursosPagina, title: 'Cursos · Asistente de apuntes' },
  { path: 'preguntar', component: Chat, title: 'Preguntar · Asistente de apuntes' },
  { path: 'curso/:curso/leccion/:numero', component: LeccionPagina, title: 'Lección · Asistente de apuntes' },
  { path: '**', redirectTo: '' },
];
