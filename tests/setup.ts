import { preview } from 'vite'
export default async function serve() {
  const server = await preview({ preview: { host: 'localhost', port: 4189, strictPort: true } })
  return async () => {
    await server.close()
  }
}
