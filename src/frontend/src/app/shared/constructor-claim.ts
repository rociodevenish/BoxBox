export interface ConstructorClaim {
 teamId:string;constructorId:string;constructorName:string;playerId:string|null;control:string;approved:boolean;assignmentRevision:number;
 claimantName:string|null;guestClaim:boolean;lastUsedBy:string|null;
}
export interface LobbyPlayer {playerId:string;name:string}
export interface ConstructorLobby {sessionId:string;revision:number;lifecycle:string;teams:ConstructorClaim[];campaignId?:string|null;joinCode:string;joinUrl:string}
