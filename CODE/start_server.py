import http.server
import socketserver
import webbrowser
import os

PORT = 8081
DIR = os.path.dirname(os.path.abspath(__file__))

class MyHTTPRequestHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        '': 'application/octet-stream',
        '.html': 'text/html; charset=utf-8',
        '.js': 'application/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8',
        '.json': 'application/json; charset=utf-8',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.gif': 'image/gif',
        '.ico': 'image/x-icon',
    }

os.chdir(DIR)
print('=' * 40)
print('  JiuGong DuiZhen - Local Server')
print('=' * 40)
print()
print(f'Serving at: http://127.0.0.1:{PORT}')
print(f'Directory: {DIR}')
print()

# Open browser
webbrowser.open(f'http://127.0.0.1:{PORT}/index.html')
print('Browser opened. Press Ctrl+C to stop.')
print('-' * 40)

with socketserver.TCPServer(('127.0.0.1', PORT), MyHTTPRequestHandler) as httpd:
    httpd.serve_forever()
