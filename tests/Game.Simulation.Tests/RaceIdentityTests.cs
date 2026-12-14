using Game.Simulation;
using Xunit;

namespace Game.Simulation.Tests;

public class RaceIdentityTests
{
    [Fact]
    public void Every_driver_carries_the_approved_unique_race_number_and_authored_code()
    {
        var approved = new Dictionary<string, int>
        {
            ["NOR"] = 1, ["VAN"] = 2, ["VER"] = 3, ["BOR"] = 5, ["HAD"] = 6, ["DOO"] = 7, ["GAS"] = 10, ["PER"] = 11,
            ["ANT"] = 12, ["ALO"] = 14, ["LEC"] = 16, ["STR"] = 18, ["TSU"] = 22, ["ALB"] = 23, ["ZHO"] = 24, ["OWA"] = 26,
            ["HUL"] = 27, ["LAW"] = 30, ["OCO"] = 31, ["LIN"] = 41, ["COL"] = 43, ["HAM"] = 44, ["SAI"] = 55, ["RUS"] = 63,
            ["BOT"] = 77, ["PIA"] = 81, ["BEA"] = 87, ["GIO"] = 99,
        };
        var drivers = PersonnelCatalog.Open().People.Where(p => p.Driver is not null).Select(p => RaceIdentity.Driver(p.Id)).ToArray();
        Assert.Equal(28, drivers.Length);
        Assert.Equal(approved.OrderBy(p => p.Key), drivers.Select(d => KeyValuePair.Create(d.Code, d.Number)).OrderBy(p => p.Key));
        Assert.Equal(new DriverIdentity("VER", 3), RaceIdentity.Driver("driver-max-verstappen"));
        Assert.Throws<ArgumentException>(() => RaceIdentity.Driver("driver-unknown"));
    }

    [Fact]
    public void Every_constructor_has_its_approved_team_colour()
    {
        var approved = new Dictionary<string, string>
        {
            ["mclaren"] = "#FF8000", ["ferrari"] = "#E8002D", ["red-bull-racing"] = "#3671C6", ["mercedes"] = "#27F4D2",
            ["aston-martin"] = "#229971", ["alpine"] = "#FF87BC", ["haas"] = "#B6BABD", ["racing-bulls"] = "#6692FF",
            ["williams"] = "#64C4FF", ["audi"] = "#F50537", ["cadillac"] = "#FFFFFF",
        };
        foreach (var pack in new[] { ReleaseContent.Pilot(), ReleaseContent.Cards() })
        {
            Assert.Equal(11, pack.Constructors.Length);
            Assert.All(pack.Constructors, team => Assert.Equal(approved[team.Id], RaceIdentity.TeamColour(team.Id)));
        }
        Assert.Throws<ArgumentException>(() => RaceIdentity.TeamColour("unknown"));
    }
}
