export type AppRoute =
  | { page: 'home' }
  | { page: 'auth' }
  | { page: 'rules' }
  | { page: 'rooms'; roomCode?: string }
  | { page: 'game'; roomCode?: string }
  | { page: 'admin_maps' }
  | { page: 'admin_rules' };

export function parseAppRoute(pathname: string, search: string): AppRoute {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';

  // Legacy query support (?room=1012 -> /catan/room/1012)
  const params = new URLSearchParams(search);
  const queryRoom = params.get('room');
  if (queryRoom && cleanPath === '/') {
    return { page: 'rooms', roomCode: queryRoom.trim().toUpperCase() };
  }

  if (cleanPath === '/' || cleanPath === '/home') {
    return { page: 'home' };
  }
  if (cleanPath === '/dang-nhap' || cleanPath === '/dang-ky' || cleanPath === '/login') {
    return { page: 'auth' };
  }
  if (cleanPath === '/huongdan' || cleanPath === '/huong-dan' || cleanPath === '/rules') {
    return { page: 'rules' };
  }
  if (cleanPath === '/admin/map' || cleanPath === '/admin/maps') {
    return { page: 'admin_maps' };
  }
  if (cleanPath === '/admin/luat' || cleanPath === '/admin/rules') {
    return { page: 'admin_rules' };
  }
  if (cleanPath === '/catan/play') {
    return { page: 'game' };
  }
  if (cleanPath === '/catan/room' || cleanPath === '/catan/rooms') {
    return { page: 'rooms' };
  }

  const roomMatch = cleanPath.match(/^\/catan\/room\/([A-Za-z0-9_-]+)$/i);
  if (roomMatch) {
    return { page: 'rooms', roomCode: roomMatch[1].toUpperCase() };
  }

  return { page: 'home' };
}

export function routeToPath(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'auth':
      return '/dang-nhap';
    case 'rules':
      return '/huongdan';
    case 'admin_maps':
      return '/admin/map';
    case 'admin_rules':
      return '/admin/luat';
    case 'rooms':
      return route.roomCode ? `/catan/room/${route.roomCode.toUpperCase()}` : '/catan/room';
    case 'game':
      return route.roomCode ? `/catan/room/${route.roomCode.toUpperCase()}` : '/catan/play';
  }
}
