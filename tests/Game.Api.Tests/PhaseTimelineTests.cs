using System.Net.Http.Json;
using System.Text.Json;
using Xunit;
namespace Game.Api.Tests;

public sealed partial class QualifyingTests
{
    [Fact]
    public async Task Resolved_qualifying_phase_publishes_an_ordered_timeline_with_spaced_spotlights_and_one_pace_note_per_player_car()
    {
        var clock=new Clock();var token=await LobbyTests.Identity(false);
        await using var server=Server(Store(),clock);using var client=server.CreateClient();var(id,device)=await Ready(client,token,true);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",await StartCommand(client,id))).EnsureSuccessStatusCode();
        var playerCars=new HashSet<string>();
        foreach(var team in new[]{"team-01","team-02"})
        {
            var uri=$"/api/lobbies/{id}/qualifying/teams/{team}?deviceId={device}";var own=await client.GetFromJsonAsync<JsonElement>(uri);
            foreach(var car in own.GetProperty("eligibleDrivers").EnumerateArray())playerCars.Add(car.GetProperty("entryId").GetString()!);
            Assert.False((await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying")).TryGetProperty("timeline",out _));
            (await client.PostAsJsonAsync(uri.Replace("?","/choices?"),Choice(own,"All-Out","Safe"))).EnsureSuccessStatusCode();
        }
        Assert.Equal(4,playerCars.Count);
        var state=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying");PublicOnly(state);
        var timeline=state.GetProperty("timeline");
        Assert.Equal("Q1",timeline.GetProperty("phase").GetString());
        Assert.Equal(clock.GetUtcNow(),timeline.GetProperty("startsAtUtc").GetDateTimeOffset());
        var events=timeline.GetProperty("events").EnumerateArray().ToArray();
        var at=events.Select(e=>e.GetProperty("atMs").GetInt32()).ToArray();
        Assert.Equal(0,at[0]);Assert.True(at.Zip(at.Skip(1)).All(p=>p.First<p.Second));
        Assert.All(events,e=>{Assert.NotEmpty(e.GetProperty("cars").EnumerateArray());Assert.False(string.IsNullOrWhiteSpace(e.GetProperty("text").GetString()));});
        var ranking=state.GetProperty("result").GetProperty("ranking").EnumerateArray().Select(r=>r.GetProperty("entryId").GetString()).ToArray();
        Assert.Equal(ranking.ToHashSet(),events.Where(e=>e.GetProperty("kind").GetString() is "lap" or "incident").Select(e=>e.GetProperty("cars")[0].GetString()).ToHashSet());
        for(var i=0;i<events.Length;i++)
        {
            if(!events[i].TryGetProperty("spotlight",out var spotlight))continue;
            Assert.True(spotlight.GetBoolean());Assert.Contains(events[i].GetProperty("kind").GetString(),new[]{"incident","overtake"});
            Assert.Contains(events[i].GetProperty("cars").EnumerateArray(),c=>playerCars.Contains(c.GetString()!));
            var hold=events[i].GetProperty("holdMs").GetInt32();Assert.True(hold>0);
            if(i+1<events.Length)Assert.True(at[i+1]>=at[i]+hold);
        }
        var notes=events.Where(e=>e.GetProperty("kind").GetString()=="pace").ToArray();
        Assert.All(notes,n=>Assert.Contains(n.GetProperty("cars").EnumerateArray(),c=>playerCars.Contains(c.GetString()!)));
        var owners=notes.Select(n=>n.GetProperty("cars").EnumerateArray().Select(c=>c.GetString()!).First(playerCars.Contains)).ToArray();
        Assert.Equal(owners.Length,owners.Distinct().Count());Assert.Equal(playerCars,owners.ToHashSet());
        Assert.Equal(ranking,timeline.GetProperty("result").GetProperty("classification").EnumerateArray().Select(r=>r.GetProperty("entryId").GetString()));
        Assert.Empty(timeline.GetProperty("result").GetProperty("revealedCalls").EnumerateArray());
        var duration=timeline.GetProperty("durationMs").GetInt32();Assert.True(duration>at[^1]);
        Assert.Equal(clock.GetUtcNow().AddMilliseconds(duration).AddSeconds(8),state.GetProperty("presentationDeadlineUtc").GetDateTimeOffset());
        clock.Advance((int)Math.Ceiling(duration/1000d));
        var ended=await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/qualifying");PublicOnly(ended);
        var calls=ended.GetProperty("timeline").GetProperty("result").GetProperty("revealedCalls").EnumerateArray().ToArray();
        Assert.Equal(playerCars,calls.Select(c=>c.GetProperty("entryId").GetString()!).ToHashSet());
        Assert.Equal(2,calls.Count(c=>c.GetProperty("call").GetString()=="All-Out"));
    }
    [Fact]
    public async Task Reconnecting_device_receives_the_current_offset_and_the_feed_already_played()
    {
        var clock=new Clock();var token=await LobbyTests.Identity(false);
        await using var server=Server(Store(),clock);using var client=server.CreateClient();var(id,device)=await Ready(client,token);
        Assert.Equal(System.Net.HttpStatusCode.NotFound,(await client.GetAsync($"/api/lobbies/{id}/phase-timeline")).StatusCode);
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",await StartCommand(client,id))).EnsureSuccessStatusCode();
        var uri=$"/api/lobbies/{id}/qualifying/teams/team-01?deviceId={device}";
        (await client.PostAsJsonAsync(uri.Replace("?","/choices?"),Choice(await client.GetFromJsonAsync<JsonElement>(uri)))).EnsureSuccessStatusCode();
        clock.Advance(5);
        using var anonymous=server.CreateClient();
        var position=await anonymous.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/phase-timeline");
        Assert.Equal(clock.GetUtcNow(),position.GetProperty("serverTimeUtc").GetDateTimeOffset());
        Assert.Equal(5000,position.GetProperty("offsetMs").GetInt32());
        var events=position.GetProperty("timeline").GetProperty("events").EnumerateArray().ToArray();
        var feed=position.GetProperty("feed").EnumerateArray().Select(e=>e.GetRawText()).ToArray();
        Assert.NotEmpty(feed);Assert.True(feed.Length<events.Length);
        Assert.Equal(events.Where(e=>e.GetProperty("atMs").GetInt32()<=5000).Select(e=>e.GetRawText()),feed);
    }
    [Fact]
    public void A_retirement_is_its_own_public_moment_and_holds_the_spotlight_only_for_a_player_car()
    {
        string Name(string id)=>id=="d1"?"Player One":"Rival Two";
        var beats=new[]{"d1","d2"}.Select(id=>Game.Application.PhaseTimelines.RaceBeat(new Game.Domain.RaceEvent(10,id,3,Game.Domain.RaceEventKind.Retirement),Name)!).ToArray();
        Assert.All(beats,beat=>Assert.Equal("retirement",beat.Kind));
        Assert.Equal(["Player One retires","Rival Two retires"],beats.Select(beat=>beat.Text));
        var timeline=Game.Application.PhaseTimelines.Build("Race",[3],DateTimeOffset.UnixEpoch,beats.Select(beat=>beat with{Lap=3}),new HashSet<string>{"d1"},new([],[]));
        var own=timeline.Events.Single(e=>e.Cars[0]=="d1");var rival=timeline.Events.Single(e=>e.Cars[0]=="d2");
        Assert.Equal("retirement",own.Kind);Assert.True(own.Spotlight);Assert.Equal(Game.Application.PhaseTimelines.SpotlightHoldMs,own.HoldMs);
        Assert.Equal("retirement",rival.Kind);Assert.Null(rival.Spotlight);Assert.Null(rival.HoldMs);
        Assert.Equal(own.AtMs+Game.Application.PhaseTimelines.SpotlightHoldMs,rival.AtMs);
    }
}
