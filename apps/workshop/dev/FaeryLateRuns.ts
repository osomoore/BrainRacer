import { FaeryRunPreview } from './faery/RunPreview';

/**
 * The ten scenarios that used to fall back to shared staging and now have dedicated players.
 * `?dev=FaeryLateRuns&scenario=<id>` picks one; add `&pass=0` for the failure beat and `&level=N` for a facet level.
 */
export default class FaeryLateRuns extends FaeryRunPreview {
  constructor() {
    super('FaeryLateRuns', [
      'rainyWalk', 'bigBadWind', 'sunnyMeadow', 'darkWood', 'tallTower',
      'trollBridge', 'beanstalk', 'piedPiper', 'pumpkinCoach', 'strawToGold',
    ]);
  }
}
