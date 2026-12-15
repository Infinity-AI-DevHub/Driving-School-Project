
import { LocalText } from '../../features/localization/locale';
import { InfrastructureStatus } from './infrastructure-status';

export default function SystemPage() {
  return <main className="system-page"><h1><LocalText text={"System diagnostics"} /></h1><InfrastructureStatus /></main>;
}
