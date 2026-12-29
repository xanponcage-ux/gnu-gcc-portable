import * as repository from "../repository/AGSM001Query";
import { ScheduleUpload } from "../utils/agricoPlan";

export default class AGSM001 {
  getScheduleDefaults() {
    return repository.getScheduleDefaults();
  }

  getRawMaterials() {
    return repository.getRawMaterials();
  }

  saveSchedule(upload: ScheduleUpload, userId: string) {
    return repository.saveSchedule(upload, userId);
  }
}
