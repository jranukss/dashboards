import { PageHeader } from '../ds/organisms/PageHeader'

/** A page whose contents a later epic builds; the shell and the sidebar are already live. */
export function Placeholder({ title, epic, note }: { title: string; epic?: string; note?: string }) {
  return <PageHeader title={title} meta={note ?? `This page is built in ${epic}.`} />
}
