import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const prisma = new PrismaClient();
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required');
}

// ─── JWT ──────────────────────────────────────────────────────────────────────

export function signToken(userId: string): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });
}

export async function verifyToken(token: string): Promise<{ userId: string } | null> {
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { userId: string };
    return payload;
  } catch {
    return null;
  }
}

export async function getUserById(id: string) {
  return prisma.user.findUnique({ where: { id } }).catch(() => null);
}

export async function updateUserStats(userId: string, won: boolean): Promise<void> {
  await prisma.user
    .update({
      where: { id: userId },
      data: won ? { wins: { increment: 1 } } : { losses: { increment: 1 } },
    })
    .catch(() => {}); // ignore if user no longer exists
}

// ─── HTTP Handler ─────────────────────────────────────────────────────────────

function corsHeaders(): HeadersInit {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json',
  };
}

export async function handleAuthRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() });
  }

  // POST /api/auth/register
  if (path === '/api/auth/register' && req.method === 'POST') {
    let body: { email?: string; password?: string; nickname?: string };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return json({ error: 'Invalid JSON' }, 400);
    }

    const { email, password, nickname } = body;
    if (!email || !password || !nickname) return json({ error: 'email, password and nickname are required' }, 400);
    if (password.length < 6) return json({ error: 'Password must be at least 6 characters' }, 400);
    if (nickname.trim().length < 2) return json({ error: 'Nickname must be at least 2 characters' }, 400);

    const existing = await prisma.user
      .findFirst({ where: { OR: [{ email }, { nickname }] } })
      .catch(() => null);
    if (existing) return json({ error: 'Email or nickname already taken' }, 409);

    const hashed = await bcrypt.hash(password, 10);
    const user = await prisma.user
      .create({ data: { email, password: hashed, nickname: nickname.trim() } })
      .catch(() => null);
    if (!user) return json({ error: 'Failed to create user' }, 500);

    const token = signToken(user.id);
    return json({ token, user: { id: user.id, nickname: user.nickname, email: user.email, wins: user.wins, losses: user.losses } });
  }

  // POST /api/auth/login
  if (path === '/api/auth/login' && req.method === 'POST') {
    let body: { email?: string; password?: string };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return json({ error: 'Invalid JSON' }, 400);
    }

    const { email, password } = body;
    if (!email || !password) return json({ error: 'email and password are required' }, 400);

    const user = await prisma.user.findUnique({ where: { email } }).catch(() => null);
    if (!user) return json({ error: 'Invalid credentials' }, 401);

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return json({ error: 'Invalid credentials' }, 401);

    const token = signToken(user.id);
    return json({ token, user: { id: user.id, nickname: user.nickname, email: user.email, wins: user.wins, losses: user.losses } });
  }

  // GET /api/auth/me
  if (path === '/api/auth/me' && req.method === 'GET') {
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace('Bearer ', '').trim();
    if (!token) return json({ error: 'No token provided' }, 401);

    const payload = await verifyToken(token);
    if (!payload) return json({ error: 'Invalid token' }, 401);

    const user = await getUserById(payload.userId);
    if (!user) return json({ error: 'User not found' }, 404);

    return json({ user: { id: user.id, nickname: user.nickname, email: user.email, wins: user.wins, losses: user.losses } });
  }

  return json({ error: 'Not found' }, 404);
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders() });
}
