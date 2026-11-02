using System.Text.Json;
namespace Game.Application;
/// <summary>Account lookup metadata projected from committed recovery contracts, never browser hints.</summary>
public static class SessionMembershipIndex
{
 public static string[] Members(string payload)
  =>ReadMembers(payload,false);
 public static string[] MembersForMigration(string payload)
  =>ReadMembers(payload,true);
 private static string[] ReadMembers(string payload,bool rejectInvalidRecovery)
 {
  try
  {
  using var document=JsonDocument.Parse(payload);var root=document.RootElement;if(root.ValueKind!=JsonValueKind.Object)return [];
  if(root.TryGetProperty("storageFormat",out var format)){
   if(format.GetString()!="session-brotli-json-v1")return [];
   root=BoundedRecoveryJson.Decode<JsonElement>(payload,"session-brotli-json-v1");
  }
  if(!root.TryGetProperty("schema",out var schema)||schema.GetString()!="session-recovery-v1"||!root.TryGetProperty("lobby",out var lobby)||lobby.ValueKind!=JsonValueKind.Object)return [];
  return lobby.GetProperty("players").EnumerateArray().Where(p=>p.TryGetProperty("uid",out var uid)&&uid.ValueKind==JsonValueKind.String).Select(p=>p.GetProperty("uid").GetString()!).Distinct(StringComparer.Ordinal).ToArray();
  }
  // Writes preserve raw recovery records for their authoritative reader. Initialization
  // migration must instead fail rather than commit an incomplete discovery index.
  catch(Exception error) when(!rejectInvalidRecovery&&(error is JsonException or InvalidDataException or FormatException or InvalidOperationException)){return [];}
 }
 // Versioned authored calendar identity; candidates must match authoritative saved calendars.
 public static string? CampaignCandidate(string sessionId)
 {
  const string suffix="-event-01-weekend";
  return sessionId.Length==32+suffix.Length&&sessionId.EndsWith(suffix,StringComparison.Ordinal)&&sessionId[..32].All(char.IsAsciiHexDigit)?sessionId[..32]:null;
 }
}
