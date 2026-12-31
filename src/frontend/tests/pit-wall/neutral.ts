import {expect,type Page} from '@playwright/test';
// The TV is a neutral screen: nothing personal, nothing host-only and nothing it could act with. Its only
// controls are the race board's local highlight playback, which changes nothing outside that screen.
export async function neutral(tv:Page){
 await expect(tv.getByRole('button').filter({hasNotText:/^(Skip|Replay) highlights$/})).toHaveCount(0);
 await expect(tv.locator('.own-team')).toHaveCount(0);
 for(const name of ['Race Control','Campaign management','Your team','Your next step','Season credits','Credits','Campaign navigation','Your call','Your grid','Develop bench'])await expect(tv.getByRole('region',{name,exact:true})).toHaveCount(0);
 await expect(tv.getByRole('navigation',{name:'Campaign navigation',exact:true})).toHaveCount(0);
 await expect(tv.getByRole('region',{name:/^Preparation workbench/})).toHaveCount(0);
 await expect(tv.getByText('Invite players',{exact:true})).toHaveCount(0);
}
