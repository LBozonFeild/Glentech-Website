export function createVercelApiHandler(app) {
  return (request, response) => {
    const url = new URL(request.url || '/', 'http://vercel.local');
    const route = url.searchParams.get('__vercel_path');
    if (!route) {
      response.statusCode = 404;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      response.end(JSON.stringify({ error: 'API route not found.' }));
      return;
    }

    url.searchParams.delete('__vercel_path');
    const apiPath = route.replace(/^\/+/, '');
    request.url = `/api/${apiPath}${url.search}`;
    response.setHeader('Cache-Control', 'no-store');
    return app(request, response);
  };
}
