using Game.Application;
namespace Game.Api;

// Transport state is deliberately separate from saved campaign membership and claims.
public sealed class LobbyPresence
{
 private readonly object gate=new();
 private readonly Dictionary<(string Connection,string Session),LobbyPlayer> connections=[];
 private long revision;
 public LobbyPresenceSnapshot Connect(string connection,string session,LobbyPlayer player)
 {
  lock(gate){if(connections.GetValueOrDefault((connection,session))!=player){connections[(connection,session)]=player;revision++;}return Snapshot(session);}
 }
 public IReadOnlyList<LobbyPresenceSnapshot> Disconnect(string connection)
 {
  lock(gate){var keys=connections.Keys.Where(key=>key.Connection==connection).ToArray();foreach(var key in keys)connections.Remove(key);if(keys.Length>0)revision++;return keys.Select(key=>Snapshot(key.Session)).ToArray();}
 }
 public LobbyPresenceSnapshot Snapshot(string session)
 {
  lock(gate)return new(session,revision,connections.Where(pair=>pair.Key.Session==session).Select(pair=>pair.Value).DistinctBy(player=>player.PlayerId).OrderBy(player=>player.Name,StringComparer.Ordinal).ToArray());
 }
}
