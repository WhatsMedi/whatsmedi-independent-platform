import { createEarlyAccessPost } from './handler';

const post = createEarlyAccessPost();
export async function POST(request: Request) { return post(request); }
