#!/usr/bin/env node
import net from 'node:net';
import http from 'node:http';
import { spawn } from 'node:child_process';

const DEFAULT_PORT = Number(process.env.PORT) || 3000;
const MAX_PORT_TRIES = 10;
const HEALTH_POLL_MS = 400;
const HEALTH_TIMEOUT_MS = 60_000;

/**
 * Testa se uma porta TCP está disponível em 127.0.0.1.
 */
function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close(() => resolve(true));
    });
    server.listen(port, '127.0.0.1');
  });
}

/**
 * Encontra a primeira porta livre a partir de `startPort`.
 */
async function findAvailablePort(startPort) {
  for (let offset = 0; offset < MAX_PORT_TRIES; offset++) {
    const port = startPort + offset;
    if (await isPortFree(port)) {
      return port;
    }
  }
  throw new Error(
    `Nenhuma porta livre encontrada entre ${startPort} e ${startPort + MAX_PORT_TRIES - 1}.`
  );
}

/**
 * Verifica se a URL responde HTTP 200 OK.
 */
function checkHttp200(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}

/**
 * Aguarda até a URL responder 200 OK ou atingir o timeout.
 */
async function waitForServer(url, child, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      return false;
    }
    if (await checkHttp200(url)) {
      return true;
    }
    await new Promise((r) => setTimeout(r, HEALTH_POLL_MS));
  }
  return false;
}

/**
 * Abre a URL no navegador padrão do sistema operacional (Linux, macOS ou Windows).
 */
function openBrowser(url) {
  let command;
  let args;

  if (process.platform === 'darwin') {
    command = 'open';
    args = [url];
  } else if (process.platform === 'win32') {
    command = 'cmd';
    args = ['/c', 'start', '', url];
  } else {
    command = 'xdg-open';
    args = [url];
  }

  const opener = spawn(command, args, {
    detached: true,
    stdio: 'ignore',
  });
  opener.on('error', (err) => {
    console.warn(`[abrir] Não foi possível abrir o navegador automaticamente (${err.message}).`);
    console.log(`[abrir] Acesse manualmente: ${url}`);
  });
  opener.unref();
}

async function main() {
  const port = await findAvailablePort(DEFAULT_PORT);
  if (port !== DEFAULT_PORT) {
    console.log(
      `[abrir] Aviso: porta ${DEFAULT_PORT} já está em uso. Usando a porta livre ${port}.`
    );
  }

  const url = `http://localhost:${port}`;
  const isWindows = process.platform === 'win32';
  const npmCmd = isWindows ? 'npm.cmd' : 'npm';
  const npmArgs = port === 3000 ? ['run', 'dev'] : ['run', 'dev', '--', '-p', String(port)];

  console.log(`[abrir] Iniciando CalcRent Corporate em ${url} (Ctrl+C para encerrar)...`);

  const devProcess = spawn(npmCmd, npmArgs, {
    stdio: 'inherit',
    env: { ...process.env, PORT: String(port) },
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\n[abrir] Encerrando servidor (${signal})...`);
    if (devProcess.exitCode === null) {
      devProcess.kill(signal);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  devProcess.on('exit', (code) => {
    process.exit(code ?? 0);
  });

  const ready = await waitForServer(url, devProcess, HEALTH_TIMEOUT_MS);
  if (ready && !shuttingDown) {
    console.log(`[abrir] Servidor pronto (200 OK). Abrindo ${url} no navegador...`);
    openBrowser(url);
  } else if (!shuttingDown && devProcess.exitCode === null) {
    console.warn(`[abrir] Tempo esgotado aguardando 200 OK. Acesse manualmente: ${url}`);
  }
}

main().catch((err) => {
  console.error(`[abrir] Erro: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
