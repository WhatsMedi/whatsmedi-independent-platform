import { AssignedCare } from '../patients/assigned-care'

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  return <AssignedCare page={(await searchParams).page} followUps />
}
