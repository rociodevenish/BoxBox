using System.Collections.Immutable;
using System.Text.Json;
namespace Game.Simulation;

public sealed record DriverIdentity(string Code,int Number);

/// <summary>Authored on-screen identity: a driver's code and race number, and the colour of the constructor a driver races for. Presentation only.</summary>
public static class RaceIdentity
{
 private static readonly ImmutableDictionary<string,DriverIdentity> Drivers=ReadDrivers();
 // Each colour keeps at least 3:1 contrast on every dark ground; the team name or driver code always appears beside it.
 private static readonly ImmutableDictionary<string,string> TeamColours=new Dictionary<string,string>
 {
  ["mclaren"]="#FF8000",["ferrari"]="#E8002D",["red-bull-racing"]="#3671C6",["mercedes"]="#27F4D2",["aston-martin"]="#229971",
  ["alpine"]="#FF87BC",["haas"]="#B6BABD",["racing-bulls"]="#6692FF",["williams"]="#64C4FF",["audi"]="#F50537",["cadillac"]="#FFFFFF",
 }.ToImmutableDictionary();
 /// <returns>Null for a person who is not an authored driver.</returns>
 public static DriverIdentity? Driver(string personId)=>Drivers.GetValueOrDefault(personId);
 /// <returns>Null for a team that is not one of the authored constructors.</returns>
 public static string? TeamColour(string constructorId)=>TeamColours.GetValueOrDefault(constructorId);
 private static ImmutableDictionary<string,DriverIdentity> ReadDrivers()
 {
  using var source=JsonDocument.Parse(typeof(RaceIdentity).Assembly.GetManifestResourceStream("weekend.drivers.json")!);
  return source.RootElement.GetProperty("drivers").EnumerateArray().ToImmutableDictionary(d=>d.GetProperty("id").GetString()!,
   d=>new DriverIdentity(d.GetProperty("code").GetString()!,d.GetProperty("number").GetInt32()));
 }
}
