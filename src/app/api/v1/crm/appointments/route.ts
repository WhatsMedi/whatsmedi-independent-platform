import { legacyCrmTransaction } from '@/whatsmedi/operations/legacy-route';
export async function POST(request: Request) {
  return legacyCrmTransaction(request, 'appointments');
}
