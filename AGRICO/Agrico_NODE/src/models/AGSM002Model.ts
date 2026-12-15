import * as repository from "../repository/AGSM002Query";
import { PlanEdit } from "../repository/AGSM002Query";

export default class AGSM002 {
  getPendingPlans() {
    return repository.getPendingPlans();
  }

  confirmPlan(scheduleId: string, edits: PlanEdit[], userId: string) {
    return repository.confirmPlan(scheduleId, edits, userId);
  }

  rejectPlan(scheduleId: string, userId: string) {
    return repository.rejectPlan(scheduleId, userId);
  }
}
