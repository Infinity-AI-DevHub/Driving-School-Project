// A home branch is exclusive. A shared vehicle with explicit assignments is available
// only to those branches; a complete shared vehicle without assignments is available to all.
export function vehicleBranchScope(alias: string, branchCondition: string) {
  return `EXISTS (SELECT 1 FROM branches fleet_scope WHERE ${branchCondition} AND (
    ${alias}.branch_id=fleet_scope.id OR (${alias}.branch_id IS NULL AND ${alias}.make IS NOT NULL
      AND ${alias}.model IS NOT NULL AND ${alias}.vehicle_class IS NOT NULL
      AND ${alias}.fuel_type IS NOT NULL AND ${alias}.starting_odometer IS NOT NULL
      AND (EXISTS (SELECT 1 FROM fleet_vehicle_branches assigned WHERE assigned.vehicle_id=${alias}.id AND assigned.branch_id=fleet_scope.id)
        OR NOT EXISTS (SELECT 1 FROM fleet_vehicle_branches restricted WHERE restricted.vehicle_id=${alias}.id)))))`;
}

export function vehicleAtBranch(alias: string, branch: string) {
  return vehicleBranchScope(alias, `fleet_scope.id=${branch}`);
}
