import { InfrastructureStatus } from './infrastructure-status';

export default function SystemPage() {
  return <main className="system-page"><h1>System diagnostics</h1><InfrastructureStatus /></main>;
}
